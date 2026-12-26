<?php

namespace Tests\Feature;

use App\Models\Page;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PageApiTest extends TestCase
{
    public function test_public_listing_only_returns_published_pages(): void
    {
        Page::factory()->create(['title' => 'Live']);
        Page::factory()->draft()->create(['title' => 'Hidden']);

        $response = $this->getJson('/api/v1/pages');

        $response->assertOk();
        $titles = collect($response->json('data'))->pluck('title');

        $this->assertContains('Live', $titles);
        $this->assertNotContains('Hidden', $titles);
    }

    public function test_page_size_is_capped(): void
    {
        Page::factory()->create();

        $this->getJson('/api/v1/pages?per_page=10000')
            ->assertOk()
            ->assertJsonPath('meta.per_page', 100);
    }

    /**
     * Regression: read routes are public, so $request->user() is null even with
     * a valid token. Editors could never see their own drafts.
     */
    public function test_authenticated_editor_sees_drafts(): void
    {
        Page::factory()->create(['title' => 'Live']);
        Page::factory()->draft()->create(['title' => 'Hidden']);

        Sanctum::actingAs($this->editor());

        $titles = collect($this->getJson('/api/v1/pages')->json('data'))->pluck('title');

        $this->assertContains('Hidden', $titles);
    }

    public function test_public_tree_does_not_expose_draft_descendants(): void
    {
        $parent = Page::factory()->create(['title' => 'Public parent']);
        Page::factory()->draft()->create([
            'title' => 'Draft child',
            'parent_id' => $parent->id,
        ]);

        $response = $this->getJson('/api/v1/pages/tree');

        $response->assertOk();
        $this->assertSame([], $response->json('data.0.children'));
    }

    public function test_authenticated_tree_includes_draft_descendants(): void
    {
        $parent = Page::factory()->create(['title' => 'Public parent']);
        Page::factory()->draft()->create([
            'title' => 'Draft child',
            'parent_id' => $parent->id,
        ]);

        Sanctum::actingAs($this->editor());

        $this->getJson('/api/v1/pages/tree')
            ->assertOk()
            ->assertJsonPath('data.0.children.0.title', 'Draft child');
    }

    public function test_public_request_for_a_draft_page_is_404(): void
    {
        $draft = Page::factory()->draft()->create(['slug' => 'secret']);

        $this->getJson('/api/v1/pages/secret')->assertNotFound();

        Sanctum::actingAs($this->editor());
        $this->getJson('/api/v1/pages/secret')->assertOk();
    }

    public function test_nested_page_resolves_by_path(): void
    {
        $parent = Page::factory()->create(['slug' => 'services']);
        Page::factory()->create(['slug' => 'web-design', 'parent_id' => $parent->id, 'title' => 'Web Design']);

        $response = $this->getJson('/api/v1/pages/resolve?path=/services/web-design');

        $response->assertOk()->assertJsonPath('data.title', 'Web Design');
        $this->assertSame('/services/web-design', $response->json('data.path'));
    }

    public function test_root_path_resolves_to_the_homepage(): void
    {
        Page::factory()->homepage()->create(['title' => 'Home']);

        $this->getJson('/api/v1/pages/resolve?path=/')
            ->assertOk()
            ->assertJsonPath('data.title', 'Home');
    }

    public function test_creating_a_page_requires_authentication(): void
    {
        $this->postJson('/api/v1/pages', ['title' => 'Nope'])->assertUnauthorized();
    }

    public function test_editor_can_create_a_page_with_sections_and_seo(): void
    {
        Sanctum::actingAs($this->editor());

        $response = $this->postJson('/api/v1/pages', [
            'title' => 'New Page',
            'status' => 'published',
            'sections' => [
                ['key' => 'hero', 'type' => 'hero', 'title' => 'Hello', 'content' => 'World', 'data' => ['alignment' => 'left'], 'order' => 0, 'is_visible' => true],
            ],
            'seo' => ['meta_title' => 'New Page — SEO'],
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.sections.0.type', 'hero')
            ->assertJsonPath('data.seo.meta_title', 'New Page — SEO');
    }

    public function test_search_details_say_which_parts_were_written(): void
    {
        Sanctum::actingAs($this->editor());

        $page = Page::factory()->create(['title' => 'About', 'excerpt' => 'Who we are.', 'status' => 'published']);
        $page->updateSeo(['meta_title' => 'About us']);

        // The description is filled from the page, and is marked as not written.
        $this->getJson("/api/v1/pages/{$page->id}/seo")
            ->assertOk()
            ->assertJsonPath('data.meta_description', 'Who we are.')
            ->assertJsonPath('data.written.title', true)
            ->assertJsonPath('data.written.description', false);

        $this->putJson("/api/v1/pages/{$page->id}/seo", ['meta_title' => null, 'meta_description' => 'A short note on us.'])
            ->assertOk()
            ->assertJsonPath('data.written.title', false)
            ->assertJsonPath('data.written.description', true);
    }

    public function test_updating_a_page_replaces_its_sections(): void
    {
        Sanctum::actingAs($this->editor());
        $page = Page::factory()->create();
        $page->sections()->create(['key' => 'old', 'type' => 'text', 'title' => 'Old', 'order' => 0]);

        $response = $this->putJson("/api/v1/pages/{$page->id}", [
            'sections' => [
                ['key' => 'new', 'type' => 'cta', 'title' => 'New', 'data' => [], 'order' => 0, 'is_visible' => true],
            ],
        ]);

        $response->assertOk();
        $this->assertSame(['cta'], $page->fresh()->sections->pluck('type')->all());
    }

    public function test_hidden_sections_survive_an_editor_round_trip(): void
    {
        Sanctum::actingAs($this->editor());
        $page = Page::factory()->create();
        $page->sections()->create(['key' => 'a', 'type' => 'text', 'order' => 0, 'is_visible' => true]);
        $page->sections()->create(['key' => 'b', 'type' => 'cta', 'order' => 1, 'is_visible' => false]);

        // The editor loads the page, then saves back exactly what it received.
        $loaded = $this->getJson("/api/v1/pages/{$page->id}")->json('data.sections');
        $this->assertCount(2, $loaded, 'Editors must receive hidden sections or saving would drop them.');

        $this->putJson("/api/v1/pages/{$page->id}", ['sections' => $loaded])->assertOk();

        $this->assertCount(2, $page->fresh()->sections);
    }

    public function test_nav_fields_persist(): void
    {
        Sanctum::actingAs($this->editor());
        $page = Page::factory()->create();

        $this->putJson("/api/v1/pages/{$page->id}", [
            'show_in_nav' => false,
            'nav_label' => 'Shorter',
        ])->assertOk();

        $page->refresh();
        $this->assertFalse($page->show_in_nav);
        $this->assertSame('Shorter', $page->nav_label);
    }

    public function test_page_cannot_be_moved_beneath_its_descendant(): void
    {
        Sanctum::actingAs($this->editor());
        $parent = Page::factory()->create();
        $child = Page::factory()->create(['parent_id' => $parent->id]);

        $this->putJson("/api/v1/pages/{$parent->id}", ['parent_id' => $child->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('parent_id');
    }

    public function test_unknown_templates_and_section_types_are_rejected(): void
    {
        Sanctum::actingAs($this->editor());

        $this->postJson('/api/v1/pages', [
            'title' => 'Invalid page',
            'template' => 'missing-template',
            'sections' => [['type' => 'unknown-section']],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['template', 'sections.0.type']);
    }

    public function test_an_installed_theme_is_a_valid_template(): void
    {
        Sanctum::actingAs($this->editor());

        // Shopfront ships with the CMS, so its folder is always there.
        $this->postJson('/api/v1/pages', ['title' => 'Themed', 'template' => 'shopfront'])
            ->assertCreated()->assertJsonPath('data.template', 'shopfront');

        $this->postJson('/api/v1/pages', ['title' => 'Plain', 'template' => 'landing'])
            ->assertCreated()->assertJsonPath('data.template', 'landing');
    }

    public function test_an_editor_can_preview_a_page_that_is_not_on_the_site_yet(): void
    {
        $page = Page::create([
            'title' => 'Open day', 'status' => 'draft',
        ]);
        $page->sections()->create(['key' => 'hero', 'type' => 'hero', 'title' => 'Doors open at ten', 'order' => 0, 'is_visible' => true]);

        $this->getJson("/api/v1/pages/{$page->id}/preview")->assertUnauthorized();

        $user = \App\Models\User::factory()->create();
        $response = $this->actingAs($user, 'sanctum')->get("/api/v1/pages/{$page->id}/preview");

        $response->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->assertStringContainsString('Doors open at ten', $response->getContent());
        $this->assertStringContainsString('<html data-tuxcms-preview', $response->getContent());
    }

    /** Unticking the homepage in the editor once left a live site with no front page. */
    public function test_saving_the_homepage_with_the_flag_off_keeps_it_the_homepage(): void
    {
        $home = Page::factory()->homepage()->create(['title' => 'Home']);
        Sanctum::actingAs($this->editor());

        $response = $this->putJson("/api/v1/pages/{$home->id}", ['title' => 'Home', 'is_homepage' => false]);

        $response->assertOk()->assertJsonPath('data.is_homepage', true)->assertJsonPath('data.path', '/');
    }

    public function test_the_homepage_cannot_be_deleted_while_other_pages_exist(): void
    {
        $home = Page::factory()->homepage()->create(['title' => 'Home']);
        $about = Page::factory()->create(['title' => 'About']);
        Sanctum::actingAs($this->editor());

        $this->deleteJson("/api/v1/pages/{$home->id}")->assertStatus(422);
        $this->assertDatabaseHas('pages', ['id' => $home->id]);

        $this->deleteJson("/api/v1/pages/{$about->id}")->assertOk();
        $this->deleteJson("/api/v1/pages/{$home->id}")->assertOk();
    }
}
