<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Media;
use App\Models\Page;
use App\Models\Post;
use App\Models\Site;
use App\Models\User;
use App\Support\CurrentSite;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** What one site may use in TuxCMS Cloud, and that a self-hosted install is not limited. */
class CloudLimitsTest extends TestCase
{
    private Site $site;

    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.cloud' => true]);
        $this->site = Site::first();
        app(CurrentSite::class)->set($this->site);
        Sanctum::actingAs(User::factory()->create());
    }

    public function test_a_site_shares_one_request_allowance_across_every_caller(): void
    {
        config(['tuxcms.limits.requests_per_minute' => 3]);
        [, $plain] = ApiKey::issue('Website');

        foreach (['10.0.0.1', '10.0.0.2', '10.0.0.3'] as $ip) {
            $this->withServerVariables(['REMOTE_ADDR' => $ip])
                ->withToken($plain)->getJson('/api/v1/public/posts')->assertOk()
                ->assertHeader('X-Site-RateLimit-Limit', '3');
        }

        $this->withServerVariables(['REMOTE_ADDR' => '10.0.0.4'])
            ->withToken($plain)->getJson('/api/v1/public/posts')->assertStatus(429);

        // Another site has its own allowance.
        $other = Site::create(['name' => 'Other']);
        $otherKey = app(CurrentSite::class)->run($other, fn () => ApiKey::issue('Website')[1]);
        $this->withToken($otherKey)->getJson('/api/v1/public/posts')->assertOk();
    }

    public function test_pages_and_posts_stop_at_the_limit(): void
    {
        config(['tuxcms.limits.pages' => Page::count(), 'tuxcms.limits.posts' => Post::count()]);

        $this->postJson('/api/v1/pages', ['title' => 'One more', 'slug' => 'one-more', 'status' => 'draft', 'template' => 'default'])
            ->assertStatus(422)->assertJsonPath('errors.title.0', fn ($message) => str_contains($message, 'limit'));
        $this->postJson('/api/v1/posts', ['title' => 'One more', 'status' => 'draft'])
            ->assertStatus(422)->assertJsonPath('errors.title.0', fn ($message) => str_contains($message, 'limit'));
    }

    public function test_uploads_stop_when_the_site_is_full(): void
    {
        Storage::fake('public');
        config(['tuxcms.limits.storage_mb' => 1]);

        $this->post('/api/v1/media', ['file' => UploadedFile::fake()->image('small.jpg')->size(200)], ['Accept' => 'application/json'])
            ->assertCreated();
        // A fake image is tiny on disk; count it as the 200 KB it stands for.
        Media::query()->update(['size' => 200 * 1024]);
        $this->post('/api/v1/media', ['file' => UploadedFile::fake()->image('big.jpg')->size(900)], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors('file');

        $this->getJson('/api/v1/site/usage')->assertOk()
            ->assertJsonPath('data.storage.limit', 1024 * 1024)
            ->assertJsonPath('data.pages.limit', 200);
    }

    public function test_a_self_hosted_install_is_not_limited(): void
    {
        config(['tuxcms.cloud' => false, 'tuxcms.limits.pages' => 0, 'tuxcms.limits.requests_per_minute' => 1]);
        [, $plain] = ApiKey::issue('Website');

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk();
        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk()->assertHeaderMissing('X-Site-RateLimit-Limit');
        $this->postJson('/api/v1/pages', ['title' => 'Fine', 'slug' => 'fine', 'status' => 'draft', 'template' => 'default'])->assertCreated();
    }
}
