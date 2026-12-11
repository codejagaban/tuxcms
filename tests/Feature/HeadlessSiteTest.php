<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\Setting;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A site built elsewhere gets its name, menu and contact details in one call. */
class HeadlessSiteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withApiKey();
        foreach ([
            'site_name' => 'Acme Care', 'site_tagline' => 'Care at home', 'contact_email' => 'hello@acme.test',
            'contact_phone' => '0113 000 0000', 'social_instagram' => 'https://instagram.com/acme',
            'footer_support_email' => 'support@acme.test', 'privacy_url' => '/privacy/',
            'google_analytics_id' => 'G-SECRET', 'web3forms_access_key' => 'key-secret', 'enquiry_email' => 'inbox@acme.test',
        ] as $key => $value) {
            Setting::set($key, $value);
        }
        $about = Page::factory()->create(['title' => 'About', 'slug' => 'about', 'status' => 'published', 'published_at' => now(), 'show_in_nav' => true, 'order' => 1]);
        Page::factory()->create(['title' => 'Team', 'slug' => 'team', 'parent_id' => $about->id, 'status' => 'published', 'published_at' => now(), 'show_in_nav' => true]);
        Page::factory()->create(['title' => 'Hidden', 'slug' => 'hidden', 'status' => 'draft', 'show_in_nav' => true]);
    }

    public function test_the_site_comes_with_its_menu_contact_and_links(): void
    {
        $this->getJson('/api/v1/public/site')->assertOk()
            ->assertJsonPath('data.name', 'Acme Care')
            ->assertJsonPath('data.tagline', 'Care at home')
            ->assertJsonPath('data.navigation.0', ['label' => 'About', 'url' => '/about/', 'children' => [
                ['label' => 'Team', 'url' => '/about/team/', 'children' => []],
            ]])
            ->assertJsonPath('data.contact.email', 'hello@acme.test')
            ->assertJsonPath('data.contact.phone', '0113 000 0000')
            ->assertJsonPath('data.social', ['instagram' => 'https://instagram.com/acme'])
            ->assertJsonPath('data.footer.support_email', 'support@acme.test')
            ->assertJsonPath('data.legal', [['label' => 'Privacy', 'url' => '/privacy/']]);
    }

    public function test_secrets_never_come_through_and_a_hidden_email_stays_hidden(): void
    {
        Setting::set('hide_contact_email', '1');

        $body = $this->getJson('/api/v1/public/site')->assertOk()
            ->assertJsonPath('data.contact.email', null)
            ->assertJsonPath('data.footer.support_email', null)
            ->getContent();

        foreach (['G-SECRET', 'key-secret', 'inbox@acme.test', 'hello@acme.test', 'support@acme.test', 'Hidden'] as $secret) {
            $this->assertStringNotContainsString($secret, $body);
        }
    }
}
