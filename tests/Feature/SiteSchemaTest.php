<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\Site;
use App\Models\User;
use App\Support\CurrentSite;
use App\Support\EnquiryKinds;
use App\Support\SiteSchema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * A site built elsewhere has no theme to declare its sections, so it
 * declares them itself: the editor offers them, and the API checks them.
 */
class SiteSchemaTest extends TestCase
{
    private const SCHEMA = [
        'sections' => [
            'service_list' => [
                'label' => 'Service list',
                'blurb' => 'Every service, with what it includes.',
                'fields' => [
                    'title' => ['type' => 'text', 'label' => 'Heading'],
                    'data.badge' => ['type' => 'text', 'label' => 'Badge'],
                    'data.items' => ['type' => 'list', 'label' => 'Services', 'item' => [
                        'name' => ['type' => 'text', 'label' => 'Name', 'required' => true],
                        'link' => ['type' => 'url', 'label' => 'Link'],
                        'features' => ['type' => 'list', 'label' => 'Features', 'item' => 'text'],
                    ]],
                ],
                'defaults' => ['title' => 'Our services', 'data' => ['items' => []]],
            ],
        ],
        'enquiries' => ['booking' => ['label' => 'Booking', 'plural' => 'Bookings']],
    ];

    protected function setUp(): void
    {
        parent::setUp();

        Sanctum::actingAs($this->editor());
    }

    private function site(): Site
    {
        return Site::query()->orderBy('id')->firstOrFail();
    }

    public function test_a_site_starts_with_an_empty_schema(): void
    {
        $this->getJson('/api/v1/site/schema')->assertOk()->assertExactJson(['data' => ['sections' => [], 'enquiries' => []]]);
    }

    public function test_a_saved_schema_adds_its_types_to_the_editor_and_its_kinds_to_the_inbox(): void
    {
        $this->putJson('/api/v1/site/schema', self::SCHEMA)->assertOk()
            ->assertJsonPath('data.sections.service_list.label', 'Service list');

        $types = collect($this->getJson('/api/v1/section-types')->assertOk()->json('data.types'));
        $this->assertSame([...config('tuxcms.pages.section_types'), 'service_list'], $types->pluck('type')->all());

        $mine = $types->firstWhere('type', 'service_list');
        $this->assertSame('site', $mine['source']);
        $this->assertSame('Our services', $mine['defaults']['title']);
        $this->assertSame('list', $mine['fields']['data.items']['type']);

        $this->assertSame(['contact', 'booking'], array_keys(EnquiryKinds::declared()));
    }

    public function test_a_page_may_hold_a_declared_type_and_its_fields_are_checked(): void
    {
        SiteSchema::save($this->site(), self::SCHEMA);
        $section = fn (array $items) => ['type' => 'service_list', 'title' => 'Services', 'data' => ['badge' => 'What we do', 'items' => $items]];

        $this->postJson('/api/v1/pages', ['title' => 'Services', 'sections' => [$section([
            ['name' => 'Deep clean', 'link' => '/services/deep-clean', 'features' => ['Ovens', 'Carpets']],
        ])]])->assertCreated()->assertJsonPath('data.sections.0.data.items.0.features.1', 'Carpets');

        $this->postJson('/api/v1/pages', ['title' => 'Broken', 'sections' => [$section([
            ['link' => 'not a link', 'features' => 'one'],
        ])]])->assertUnprocessable()->assertJsonValidationErrors([
            'sections.0.data.items.0.name' => 'The Services 1 Name field is required.',
            'sections.0.data.items.0.link',
            'sections.0.data.items.0.features',
        ]);
    }

    public function test_an_undeclared_type_is_still_refused(): void
    {
        $this->postJson('/api/v1/pages', ['title' => 'Services', 'sections' => [['type' => 'service_list']]])
            ->assertUnprocessable()->assertJsonValidationErrors('sections.0.type');
    }

    public function test_a_broken_schema_is_refused_whole_and_says_what_is_wrong(): void
    {
        $cases = [
            'This site\'s schema, section type "hero": this is a built-in section type' => ['sections' => ['hero' => self::SCHEMA['sections']['service_list']]],
            'This site\'s schema, section type "list": field "data.items" has unknown type "grid"' => ['sections' => ['list' => [
                'label' => 'List', 'fields' => ['data.items' => ['type' => 'grid', 'label' => 'Items']], 'defaults' => [],
            ]]],
            'This site\'s schema: enquiry kind "Booking"' => ['enquiries' => ['Booking' => ['label' => 'Booking']]],
        ];

        foreach ($cases as $message => $schema) {
            $this->putJson('/api/v1/site/schema', [...self::SCHEMA, ...$schema])
                ->assertUnprocessable()->assertJsonValidationErrors(['schema' => $message]);
        }

        $this->assertNull($this->site()->schema);
    }

    public function test_a_type_pages_still_hold_cannot_be_dropped(): void
    {
        SiteSchema::save($this->site(), self::SCHEMA);
        $page = Page::factory()->create();
        $page->sections()->create(['type' => 'service_list', 'title' => 'Services', 'order' => 0]);

        $this->putJson('/api/v1/site/schema', ['sections' => []])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['schema' => 'pages still hold sections of the type "service_list"']);

        $page->sections()->delete();
        $this->putJson('/api/v1/site/schema', ['sections' => []])->assertOk();
        $this->assertNull($this->site()->fresh()->schema);
    }

    public function test_only_someone_who_manages_settings_may_change_it(): void
    {
        $viewer = User::factory()->create();
        $viewer->syncRoles(['viewer']);
        Sanctum::actingAs($viewer);

        $this->getJson('/api/v1/site/schema')->assertOk();
        $this->putJson('/api/v1/site/schema', self::SCHEMA)->assertForbidden();
    }

    public function test_in_the_cloud_each_site_has_its_own_types(): void
    {
        config(['tuxcms.cloud' => true]);
        $mine = Site::create(['name' => 'Mine']);
        $other = Site::create(['name' => 'Other']);
        SiteSchema::save($mine, self::SCHEMA);

        $sign = function (Site $site): void {
            $user = app(CurrentSite::class)->run($site, fn () => User::factory()->create(['current_site_id' => $site->id]));
            app(CurrentSite::class)->forget();
            Sanctum::actingAs($user);
        };

        $sign($mine);
        $this->assertContains('service_list', collect($this->getJson('/api/v1/section-types')->json('data.types'))->pluck('type')->all());

        $sign($other);
        $this->assertNotContains('service_list', collect($this->getJson('/api/v1/section-types')->json('data.types'))->pluck('type')->all());
        $this->getJson('/api/v1/site/schema')->assertExactJson(['data' => ['sections' => [], 'enquiries' => []]]);
    }
}
