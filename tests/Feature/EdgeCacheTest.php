<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Site;
use App\Models\User;
use App\Support\CurrentSite;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The cache version the Cloudflare Worker reads, written when a cloud site changes. */
class EdgeCacheTest extends TestCase
{
    private Site $site;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'tuxcms.cloud' => true,
            'tuxcms.edge' => ['account' => 'acct', 'namespace' => 'ns', 'token' => 'secret'],
        ]);
        $this->site = Site::first();
        app(CurrentSite::class)->set($this->site);
        Http::fake(['api.cloudflare.com/*' => Http::response(['success' => true])]);
    }

    public function test_a_change_writes_the_site_a_new_version_once(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/v1/posts', ['title' => 'Hello', 'status' => 'published'])->assertCreated();

        Http::assertSentCount(1);
        Http::assertSent(fn (Request $request) => $request->method() === 'PUT'
            && $request->url() === "https://api.cloudflare.com/client/v4/accounts/acct/storage/kv/namespaces/ns/values/site:{$this->site->id}"
            && $request->hasHeader('Authorization', 'Bearer secret')
            && ctype_digit($request->body()));
    }

    public function test_suspending_a_site_retires_its_kept_answers(): void
    {
        $this->withoutDefer();
        $this->artisan('site:suspend', ['site' => $this->site->id])->assertSuccessful();

        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), "values/site:{$this->site->id}"));
    }

    public function test_an_answer_names_its_site_for_the_worker(): void
    {
        [, $plain] = ApiKey::issue('Website');

        $this->withToken($plain)->getJson('/api/v1/public/posts')
            ->assertOk()->assertHeader('X-TuxCMS-Site', (string) $this->site->id);
    }

    public function test_nothing_is_written_without_cloudflare_or_when_self_hosted(): void
    {
        config(['tuxcms.edge.token' => null]);
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/posts', ['title' => 'Hello', 'status' => 'published'])->assertCreated();

        config(['tuxcms.edge.token' => 'secret', 'tuxcms.cloud' => false]);
        [, $plain] = ApiKey::issue('Website');
        $this->postJson('/api/v1/posts', ['title' => 'Again', 'status' => 'published'])->assertCreated();
        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk()->assertHeaderMissing('X-TuxCMS-Site');

        Http::assertNothingSent();
    }

    public function test_a_failed_write_does_not_fail_the_change(): void
    {
        Http::fake(['api.cloudflare.com/*' => Http::response('down', 500)]);
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/v1/posts', ['title' => 'Hello', 'status' => 'published'])->assertCreated();
    }
}
