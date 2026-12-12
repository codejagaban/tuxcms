<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Enquiry;
use App\Models\Post;
use App\Models\Site;
use App\Models\Webhook;
use App\Support\CurrentSite;
use App\Support\PreviewLink;
use App\Support\SpamFilter;
use Tests\TestCase;

/** The API key says which site is asking, and only that site's content is served. */
class SiteApiTest extends TestCase
{
    private Site $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->other = Site::create(['name' => 'Other']);
    }

    public function test_a_key_reads_only_its_own_sites_content(): void
    {
        Post::create(['title' => 'Mine', 'status' => 'published', 'published_at' => now()]);
        [, $theirs] = $this->onSite($this->other, function () {
            Post::create(['title' => 'Theirs', 'status' => 'published', 'published_at' => now()]);

            return ApiKey::issue('Theirs');
        });

        $this->withToken($theirs)->getJson('/api/v1/public/posts')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Theirs');
        $this->withToken($theirs)->getJson('/api/v1/public/posts/mine')->assertNotFound();
    }

    public function test_keys_and_webhooks_belong_to_their_site(): void
    {
        $this->onSite($this->other, function (): void {
            ApiKey::publicKey();
            ApiKey::replacePreviewKey();
            Webhook::create(['name' => 'Build', 'url' => 'https://example.com/build', 'areas' => ['posts']]);
        });
        app(CurrentSite::class)->forget();

        $this->assertNull(ApiKey::previewKey());
        $this->assertSame(0, Webhook::count());
        $mine = ApiKey::publicKey()->id;
        $this->assertNotSame($mine, $this->onSite($this->other, fn () => ApiKey::publicKey()->id));
    }

    public function test_in_the_cloud_the_open_endpoints_need_a_key(): void
    {
        config(['tuxcms.cloud' => true]);

        $this->getJson('/api/v1/pages')->assertUnauthorized();
        $this->getJson('/api/v1/form-token')->assertUnauthorized();
        $this->postJson('/api/v1/enquiries', $this->enquiry())->assertUnauthorized();
    }

    public function test_in_the_cloud_a_form_is_kept_on_the_keys_site(): void
    {
        [, $plain] = $this->onSite($this->other, fn () => ApiKey::issue('Theirs'));
        app(CurrentSite::class)->forget();
        config(['tuxcms.cloud' => true]);

        $this->withToken($plain)->postJson('/api/v1/enquiries', $this->enquiry())->assertCreated();

        $this->assertSame(1, $this->onSite($this->other, fn () => Enquiry::count()));
    }

    public function test_a_self_hosted_install_keeps_its_open_endpoints_open(): void
    {
        $this->getJson('/api/v1/pages')->assertOk();
        $this->withToken('not-a-key')->postJson('/api/v1/enquiries', $this->enquiry())->assertCreated();
    }

    public function test_a_preview_link_opens_drafts_only_on_its_own_site(): void
    {
        $token = PreviewLink::token('/about');
        [, $theirs] = $this->onSite($this->other, fn () => ApiKey::replacePreviewKey());
        app(CurrentSite::class)->forget();
        [, $mine] = ApiKey::replacePreviewKey();

        $this->withToken($theirs)->getJson('/api/v1/public/preview/verify?token='.urlencode($token))->assertForbidden();
        $this->withToken($mine)->getJson('/api/v1/public/preview/verify?token='.urlencode($token))->assertOk();
    }

    private function enquiry(): array
    {
        return ['type' => 'contact', 'name' => 'Pat', 'email' => 'pat@example.com', 'message' => 'Hello there.', 'consent' => '1', 'form_token' => SpamFilter::issueToken(time() - 40)];
    }

    private function onSite(Site $site, callable $then): mixed
    {
        app(CurrentSite::class)->set($site);

        return $then();
    }
}
