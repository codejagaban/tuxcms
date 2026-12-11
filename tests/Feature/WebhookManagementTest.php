<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Webhook;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** An admin adds, edits, tests and removes webhooks; nobody else can. */
class WebhookManagementTest extends TestCase
{
    private const URL = 'https://api.vercel.com/v1/integrations/deploy/prj_123/s3cr3tt0k3n';

    public function test_only_an_admin_manages_webhooks(): void
    {
        Sanctum::actingAs(User::factory()->role('editor')->create());

        $this->getJson('/api/v1/webhooks')->assertForbidden();
        $this->postJson('/api/v1/webhooks', ['name' => 'Vercel', 'url' => self::URL])->assertForbidden();
    }

    public function test_the_address_goes_in_whole_and_comes_back_cut_short(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->postJson('/api/v1/webhooks', ['name' => 'Vercel', 'url' => self::URL, 'areas' => ['posts', 'posts']])->assertCreated()
            ->assertJsonPath('data.url', 'api.vercel.com/v1/integratio…')
            ->assertJsonPath('data.areas', ['posts']);

        $this->assertSame(self::URL, Webhook::first()->url);
        $this->assertStringNotContainsString('s3cr3t', $this->getJson('/api/v1/webhooks')->getContent());
        $this->assertStringNotContainsString('s3cr3t', (string) \DB::table('webhooks')->value('url'));
    }

    public function test_an_edit_without_an_address_keeps_the_saved_one(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $hook = Webhook::create(['name' => 'Vercel', 'url' => self::URL]);

        $this->putJson("/api/v1/webhooks/{$hook->id}", ['name' => 'Main site', 'url' => '', 'areas' => []])->assertOk()
            ->assertJsonPath('data.name', 'Main site')
            ->assertJsonPath('data.areas', null);

        $this->assertSame(self::URL, $hook->fresh()->url);
    }

    public function test_only_https_addresses_on_the_internet_are_taken(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        foreach (['http://example.com/hook', 'https://localhost/hook', 'https://10.0.0.5/hook', 'https://169.254.169.254/latest',
            'https://printer.local/x', 'https://intranet/x', 'https://user:pass@example.com/x', 'not a url'] as $url) {
            $this->postJson('/api/v1/webhooks', ['name' => 'Bad', 'url' => $url])->assertJsonValidationErrors('url');
        }
        $this->postJson('/api/v1/webhooks', ['name' => 'Bad', 'url' => self::URL, 'areas' => ['settings']])->assertJsonValidationErrors('areas.0');
        $this->assertDatabaseCount('webhooks', 0);
    }

    public function test_the_test_button_calls_it_once_and_reports_the_answer(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $hook = Webhook::create(['name' => 'Vercel', 'url' => self::URL]);

        Http::fake(['*' => Http::sequence()->push(['job' => 'queued'], 201)->push('', 404)]);
        $this->postJson("/api/v1/webhooks/{$hook->id}/test")->assertOk()
            ->assertJsonPath('message', 'Vercel answered 201.')
            ->assertJsonPath('data.last_status', 201);
        Http::assertSent(fn ($request) => $request['event'] === 'test');

        $this->postJson("/api/v1/webhooks/{$hook->id}/test")->assertStatus(422)
            ->assertJsonPath('data.last_error', 'It answered 404.');
    }

    public function test_removing_a_webhook(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $hook = Webhook::create(['name' => 'Vercel', 'url' => self::URL]);

        $this->deleteJson("/api/v1/webhooks/{$hook->id}")->assertOk();
        $this->assertDatabaseCount('webhooks', 0);
    }
}
