<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Site;
use App\Models\User;
use App\Support\CurrentSite;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** TuxCMS Cloud: a suspended site answers neither its API nor its dashboard, and keeps its content. */
class SiteSuspensionTest extends TestCase
{
    private Site $site;

    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.cloud' => true]);
        $this->site = Site::first();
        app(CurrentSite::class)->set($this->site);
    }

    public function test_a_suspended_site_answers_neither_its_api_nor_its_dashboard(): void
    {
        [, $plain] = ApiKey::issue('Website');
        $user = User::factory()->create();
        $this->artisan('site:suspend', ['site' => $this->site->id])->assertSuccessful();
        app(CurrentSite::class)->forget();

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertForbidden()
            ->assertJsonPath('message', Site::SUSPENDED);

        Sanctum::actingAs($user);
        $this->getJson('/api/v1/posts')->assertForbidden();
        // Who am I still answers, so the dashboard can say why.
        $this->getJson('/api/v1/auth/me')->assertOk()->assertJsonPath('data.site.suspended', true);
    }

    public function test_lifting_the_suspension_lets_it_answer_again(): void
    {
        [, $plain] = ApiKey::issue('Website');
        $this->artisan('site:suspend', ['site' => $this->site->id])->assertSuccessful();
        $this->artisan('site:suspend', ['site' => $this->site->id, '--lift' => true])->assertSuccessful();
        app(CurrentSite::class)->forget();

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk();
    }

    public function test_a_self_hosted_install_ignores_it(): void
    {
        [, $plain] = ApiKey::issue('Website');
        $this->site->forceFill(['suspended_at' => now()])->save();
        config(['tuxcms.cloud' => false]);

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk();
    }
}
