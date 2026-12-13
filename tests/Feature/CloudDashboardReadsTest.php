<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\Site;
use App\Models\User;
use App\Support\CurrentSite;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The dashboard reads pages through the public routes, signed in and without a key. */
class CloudDashboardReadsTest extends TestCase
{
    public function test_a_signed_in_person_reads_the_pages_of_their_own_site(): void
    {
        config(['tuxcms.cloud' => true]);
        $mine = Site::create(['name' => 'Mine']);
        $other = Site::create(['name' => 'Other']);

        $user = app(CurrentSite::class)->run($mine, function () use ($mine) {
            $user = User::factory()->create(['current_site_id' => $mine->id]);
            Page::create(['title' => 'Mine draft', 'slug' => 'mine-draft', 'status' => 'draft', 'template' => 'default']);

            return $user;
        });
        app(CurrentSite::class)->run($other, fn () => Page::create(['title' => 'Theirs', 'slug' => 'theirs', 'status' => 'published', 'template' => 'default']));
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($user);

        $titles = collect($this->getJson('/api/v1/pages?per_page=100')->assertOk()->json('data'))->pluck('title');
        $this->assertTrue($titles->contains('Mine draft'));
        $this->assertFalse($titles->contains('Theirs'));
    }

    public function test_without_a_key_or_a_sign_in_the_cloud_still_asks_for_a_key(): void
    {
        config(['tuxcms.cloud' => true]);

        $this->getJson('/api/v1/pages')->assertStatus(401);
    }

    public function test_signing_in_answers_with_the_site_the_person_works_on(): void
    {
        config(['tuxcms.cloud' => true]);
        $site = Site::create(['name' => 'Fieldwork']);
        app(CurrentSite::class)->run($site, fn () => User::factory()->create(['email' => 'ada@example.com', 'password' => 'secret-pass']));
        app(CurrentSite::class)->forget();

        $this->postJson('/api/v1/auth/login', ['email' => 'ada@example.com', 'password' => 'secret-pass'])
            ->assertOk()
            ->assertJsonPath('data.site.id', $site->id)
            ->assertJsonPath('data.sites.0.name', 'Fieldwork')
            ->assertJsonPath('data.permissions', fn ($permissions) => count($permissions) > 0);
    }
}
