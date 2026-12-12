<?php

namespace Tests\Feature;

use App\Models\Setting;
use App\Models\User;
use App\Support\InvalidThemeManifest;
use App\Support\ThemeManifest;
use Illuminate\Support\Facades\View;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A theme can declare settings, which editors then change under Settings. */
class ThemeSettingsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        View::addLocation(base_path('tests/Fixtures/views'));
        Sanctum::actingAs(User::factory()->create());
    }

    public function test_the_site_themes_settings_are_offered_in_their_groups(): void
    {
        config(['site.theme' => 'schematest']);

        $groups = $this->getJson('/api/v1/theme-settings')->assertOk()->json('data');

        $this->assertSame('Promotions', $groups[0]['group']);
        $this->assertSame(['promo_banner', 'promo_link'], array_column($groups[0]['fields'], 'key'));
        $this->assertSame('textarea', $groups[0]['fields'][0]['type']);
        $this->assertSame('Shown above the menu.', $groups[0]['fields'][0]['help']);
    }

    /** A theme of its own in a throwaway view folder, with the given theme.json. */
    private function themeWithManifest(string $name, array $manifest): void
    {
        $root = storage_path('framework/testing/views-'.uniqid());
        \Illuminate\Support\Facades\File::ensureDirectoryExists("{$root}/site/themes/{$name}");
        file_put_contents("{$root}/site/themes/{$name}/theme.json", json_encode($manifest));
        $this->beforeApplicationDestroyed(fn () => \Illuminate\Support\Facades\File::deleteDirectory($root));
        View::addLocation($root);
        config(['site.theme' => $name]);
    }

    public function test_a_theme_can_keep_the_email_off_the_site_with_no_switch_to_show_it(): void
    {
        Setting::set('contact_email', 'office@example.com', 'contact');
        Setting::set('hide_contact_email', '', 'contact');

        config(['site.theme' => 'schematest']);
        $this->assertSame('office@example.com', \App\Support\Site::contact()['email'] ?? null);
        $this->getJson('/api/v1/theme-settings')->assertJsonPath('email_always_hidden', false);

        $this->themeWithManifest('quiettest', ['hide_contact_email' => true]);
        $this->assertArrayNotHasKey('email', \App\Support\Site::contact());
        $this->getJson('/api/v1/theme-settings')->assertOk()->assertJsonPath('email_always_hidden', true);
    }

    public function test_a_theme_that_hides_the_email_must_say_true_or_false(): void
    {
        $this->themeWithManifest('vaguetest', ['hide_contact_email' => 'yes']);

        $this->expectException(InvalidThemeManifest::class);
        ThemeManifest::hidesContactEmail('vaguetest');
    }

    public function test_a_setting_the_core_already_shows_is_left_to_the_core(): void
    {
        config(['site.theme' => 'schematest']);

        $keys = collect($this->getJson('/api/v1/theme-settings')->json('data'))->flatMap(fn ($group) => array_column($group['fields'], 'key'));

        $this->assertNotContains('contact_email', $keys);
    }

    public function test_an_installed_theme_the_site_does_not_use_offers_nothing(): void
    {
        config(['site.theme' => 'shopfront']);

        $keys = collect($this->getJson('/api/v1/theme-settings')->json('data'))->flatMap(fn ($group) => array_column($group['fields'], 'key'));

        $this->assertNotContains('promo_banner', $keys);
        $this->assertContains('docs_url', $keys);
    }

    public function test_a_theme_setting_is_saved_like_any_other(): void
    {
        config(['site.theme' => 'schematest']);

        $this->putJson('/api/v1/settings', ['settings' => ['promo_banner' => 'Spring offer']])->assertOk();

        $this->assertSame('Spring offer', Setting::getString('promo_banner'));
    }

    public function test_the_list_needs_a_sign_in(): void
    {
        $this->app['auth']->forgetGuards();

        $this->getJson('/api/v1/theme-settings')->assertUnauthorized();
    }

    public function test_a_badly_declared_setting_is_named(): void
    {
        foreach ([
            [['Promo' => ['label' => 'Promo']], 'setting "Promo": a key must be'],
            [['promo' => []], 'setting "promo": "label" is required'],
            [['promo' => ['label' => 'Promo', 'type' => 'colour']], 'setting "promo" has unknown type "colour"'],
            [['promo' => ['label' => 'Promo', 'width' => 2]], 'setting "promo" has unknown keys: width'],
            [['promo', 'link'], '"settings" must be an object keyed by setting key'],
        ] as [$settings, $message]) {
            try {
                ThemeManifest::parseSettings('acme', $settings);
                $this->fail('The settings were accepted: '.json_encode($settings));
            } catch (InvalidThemeManifest $e) {
                $this->assertStringContainsString('Theme "acme": '.$message, $e->getMessage());
            }
        }
    }
}
