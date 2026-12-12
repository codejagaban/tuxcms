<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Page;
use App\Models\Post;
use App\Models\Setting;
use App\Models\User;
use App\Support\PreviewLink;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A site built elsewhere shows an editor a draft, with the preview key only. */
class DraftPreviewTest extends TestCase
{
    public function test_the_preview_key_reads_draft_pages_and_posts(): void
    {
        [, $plain] = ApiKey::replacePreviewKey();
        $parent = Page::factory()->create(['slug' => 'services', 'status' => 'draft']);
        Page::factory()->create(['slug' => 'design', 'parent_id' => $parent->id, 'status' => 'draft', 'title' => 'Design']);
        Post::create(['title' => 'Coming soon', 'slug' => 'coming-soon', 'status' => 'draft', 'body' => '<p>Not yet</p>']);

        $this->withToken($plain)->getJson('/api/v1/public/preview/pages?path=/services/design/')
            ->assertOk()->assertJsonPath('data.title', 'Design')->assertHeader('Cache-Control', 'no-store, private');
        $this->withToken($plain)->getJson('/api/v1/public/preview/posts/coming-soon')
            ->assertOk()->assertJsonPath('data.body', '<p>Not yet</p>')->assertJsonPath('data.status', 'draft');
        $this->withToken($plain)->getJson('/api/v1/public/preview/pages?path=/nowhere')->assertNotFound();
    }

    public function test_the_public_key_cannot_read_drafts(): void
    {
        $public = ApiKey::publicKey()->secret;

        $this->withToken($public)->getJson('/api/v1/public/preview/posts/anything')->assertForbidden()
            ->assertJsonPath('message', fn ($message) => str_contains($message, 'preview key'));
        $this->flushHeaders()->getJson('/api/v1/public/preview/verify')->assertUnauthorized();
    }

    public function test_the_preview_key_also_reads_published_content(): void
    {
        [, $plain] = ApiKey::replacePreviewKey();

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk();
    }

    public function test_replacing_the_preview_key_switches_the_old_one_off_at_once(): void
    {
        [, $old] = ApiKey::replacePreviewKey();
        [, $new] = ApiKey::replacePreviewKey();

        $this->assertStringStartsWith('tux_prv_', $new);
        $this->withToken($old)->getJson('/api/v1/public/preview/verify')->assertUnauthorized();
        $this->assertSame(1, ApiKey::where('kind', ApiKey::PREVIEW)->count());
        // Only its hash is kept, so it cannot be shown again.
        $this->assertNull(ApiKey::previewKey()->getAttributes()['secret']);
    }

    public function test_a_preview_link_token_is_checked_with_the_preview_key(): void
    {
        [, $plain] = ApiKey::replacePreviewKey();
        $token = PreviewLink::token('/blog/coming-soon/');

        $this->withToken($plain)->getJson('/api/v1/public/preview/verify?token='.$token)
            ->assertOk()->assertJsonPath('data.path', '/blog/coming-soon/');
        $this->withToken($plain)->getJson('/api/v1/public/preview/verify?token='.$token.'x')->assertForbidden();
        $this->withToken($plain)->getJson('/api/v1/public/preview/verify?token='.PreviewLink::token('/old/', time() - 1))->assertForbidden();
    }

    public function test_an_editor_gets_a_preview_link_for_a_page_or_a_post(): void
    {
        Sanctum::actingAs(User::factory()->role('author')->create());
        $page = Page::factory()->create(['slug' => 'about', 'status' => 'draft']);
        $post = Post::create(['title' => 'Draft', 'slug' => 'draft', 'status' => 'draft']);

        $this->postJson("/api/v1/pages/{$page->id}/preview-link")->assertStatus(422)
            ->assertJsonPath('message', fn ($message) => str_contains($message, 'address'));

        Setting::set('preview_site_url', 'https://acme.test/', 'general');
        $url = $this->postJson("/api/v1/posts/{$post->id}/preview-link")->assertOk()->json('data.url');

        $this->assertStringStartsWith('https://acme.test/api/draft?path=%2Fblog%2Fdraft%2F&token=', $url);
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        $this->assertSame('/blog/draft/', PreviewLink::verify($query['token']));
    }

    public function test_only_a_settings_manager_replaces_the_preview_key(): void
    {
        Sanctum::actingAs(User::factory()->role('editor')->create());
        $this->postJson('/api/v1/api-keys/preview')->assertForbidden();

        Sanctum::actingAs(User::factory()->role('admin')->create());
        $key = $this->postJson('/api/v1/api-keys/preview')->assertCreated()->json('preview.key');
        $this->assertStringStartsWith('tux_prv_', $key);
        // Afterwards the list says a preview key exists, but never shows it.
        $this->getJson('/api/v1/api-keys')->assertOk()
            ->assertJsonPath('preview.prefix', substr($key, 0, 12))
            ->assertJsonMissingPath('preview.key');
    }

    public function test_the_site_addresses_are_saved_without_leaving_anything_to_publish(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        \App\Support\PublishState::markPublished(now()->subMinute());

        $this->putJson('/api/v1/api-keys/preview-sites', ['urls' => ['not an address']])->assertUnprocessable()
            ->assertJsonValidationErrors('urls.0');
        $this->putJson('/api/v1/api-keys/preview-sites', ['urls' => ['https://acme.test/', '', 'https://staging.acme.test', 'https://acme.test']])
            ->assertOk()
            ->assertExactJson(['preview_sites' => ['https://acme.test', 'https://staging.acme.test']]);
        $this->getJson('/api/v1/api-keys')->assertJsonPath('preview_sites', ['https://acme.test', 'https://staging.acme.test']);
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.preview_sites.1', 'https://staging.acme.test');
        $this->assertFalse(\App\Support\PublishState::hasPendingChanges());
    }

    public function test_a_preview_link_opens_on_the_site_chosen_or_the_first(): void
    {
        Sanctum::actingAs(User::factory()->role('author')->create());
        $page = Page::factory()->create(['slug' => 'about', 'status' => 'draft']);
        Setting::set('preview_site_url', "https://acme.test\nhttps://staging.acme.test", 'general');

        $this->postJson("/api/v1/pages/{$page->id}/preview-link", ['site' => 'https://staging.acme.test'])
            ->assertJsonPath('data.url', fn ($url) => str_starts_with($url, 'https://staging.acme.test/api/draft?'));
        // An address that is not one of the sites is never used.
        $this->postJson("/api/v1/pages/{$page->id}/preview-link", ['site' => 'https://evil.test'])
            ->assertJsonPath('data.url', fn ($url) => str_starts_with($url, 'https://acme.test/api/draft?'));
    }
}
