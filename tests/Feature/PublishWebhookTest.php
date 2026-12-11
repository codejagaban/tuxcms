<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\Post;
use App\Models\Webhook;
use App\Support\PublishState;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Publish calls the webhooks for what changed, and never fails because of one. */
class PublishWebhookTest extends TestCase
{
    private string $output;

    protected function setUp(): void
    {
        parent::setUp();
        $this->output = storage_path('framework/testing/hooks-'.uniqid());
        File::ensureDirectoryExists($this->output);
        config(['site.output_path' => $this->output, 'site.url' => 'https://example.test']);
        $this->seedSiteSettings();
        Page::factory()->homepage()->create(['title' => 'Welcome']);
        Sanctum::actingAs($this->editor());
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->output);
        parent::tearDown();
    }

    private function hook(string $name, string $url, ?array $areas = null): Webhook
    {
        return Webhook::create(['name' => $name, 'url' => $url, 'areas' => $areas]);
    }

    public function test_publish_calls_every_webhook_and_says_so(): void
    {
        Http::fake(['*' => Http::response(['ok' => true], 201)]);
        $this->hook('Vercel', 'https://api.vercel.com/v1/integrations/deploy/prj_1/secret');

        $this->postJson('/api/v1/site/publish')->assertOk()
            ->assertJsonPath('data.webhooks.0.ok', true)
            ->assertJsonPath('message', 'Site published, and Vercel was told to rebuild.');

        Http::assertSent(fn (Request $request) => $request->url() === 'https://api.vercel.com/v1/integrations/deploy/prj_1/secret'
            && $request['event'] === 'publish'
            && $request['site'] === 'https://example.test'
            && $request['changed'] === PublishState::AREAS);
        $this->assertSame(201, Webhook::first()->last_status);
    }

    public function test_a_webhook_for_one_area_is_called_only_when_it_changed(): void
    {
        Http::fake(['*' => Http::response()]);
        $this->postJson('/api/v1/site/publish')->assertOk();

        $this->hook('Blog only', 'https://blog.example.com/rebuild', ['posts']);
        $this->hook('Jobs only', 'https://jobs.example.com/rebuild', ['jobs']);
        $this->travel(2)->seconds();
        Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'published', 'body' => '<p>Hi</p>', 'published_at' => now()]);

        $this->postJson('/api/v1/site/publish')->assertOk()
            ->assertJsonPath('data.changed', ['posts'])
            ->assertJsonCount(1, 'data.webhooks')
            ->assertJsonPath('data.webhooks.0.name', 'Blog only');

        Http::assertSent(fn (Request $request) => str_contains($request->url(), 'blog.example.com'));
        Http::assertNotSent(fn (Request $request) => str_contains($request->url(), 'jobs.example.com'));
    }

    public function test_a_failing_webhook_does_not_fail_the_publish(): void
    {
        Http::fake(['*' => Http::response('nope', 500)]);
        $hook = $this->hook('Netlify', 'https://api.netlify.com/build_hooks/abc');

        $this->postJson('/api/v1/site/publish')->assertOk()
            ->assertJsonPath('data.webhooks.0.ok', false)
            ->assertJsonPath('message', fn ($message) => str_contains($message, 'Netlify did not take the rebuild call'));

        $this->assertFileExists($this->output.'/index.html');
        $this->assertSame('It answered 500.', $hook->fresh()->last_error);
    }

    public function test_an_address_inside_the_network_is_never_called(): void
    {
        Http::fake();
        Webhook::forceCreate(['name' => 'Sneaky', 'url' => 'https://127.0.0.1/admin', 'areas' => null]);

        $this->postJson('/api/v1/site/publish')->assertOk()->assertJsonPath('data.webhooks.0.ok', false);

        Http::assertNothingSent();
    }
}
