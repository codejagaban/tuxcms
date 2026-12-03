<?php

namespace Tests\Feature;

use App\Models\Deployment;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\User;
use App\Support\Fleet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FleetSpamTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'tuxfleet_test-key';

    private function enquiry(string $name, string $status = 'spam'): Enquiry
    {
        return Enquiry::forceCreate([
            'type' => 'contact', 'name' => $name, 'email' => strtolower($name).'@example.com',
            'message' => "Message from {$name}", 'delivery_status' => $status, 'spam_reason' => $status === 'spam' ? 'Sales pitch' : null,
        ]);
    }

    private function application(string $name, string $status = 'spam'): JobApplication
    {
        Storage::disk('local')->put("job-applications/{$name}.pdf", 'cv');

        return JobApplication::forceCreate([
            'name' => $name, 'email' => 'a@example.com', 'cover_letter' => 'Hello',
            'cv_path' => "job-applications/{$name}.pdf", 'cv_name' => "{$name}.pdf", 'delivery_status' => $status,
        ]);
    }

    private function signedJson(string $method, string $path, array $data = []): \Illuminate\Testing\TestResponse
    {
        $body = json_encode($data);
        $at = time();
        $nonce = bin2hex(random_bytes(8));

        return $this->call($method, '/'.$path, [], [], [], [
            'HTTP_X_TUX_TIMESTAMP' => (string) $at,
            'HTTP_X_TUX_NONCE' => $nonce,
            'HTTP_X_TUX_SIGNATURE' => Fleet::sign(self::KEY, $method, $path, $body, $at, $nonce),
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
        ], $body);
    }

    // ── On each site ─────────────────────────────────────

    public function test_a_site_lists_only_its_held_spam_to_a_signed_panel_request(): void
    {
        config(['tuxcms.fleet.key' => self::KEY]);
        Storage::fake('local');
        $this->enquiry('Bot');
        $this->enquiry('Real', 'sent');
        $this->application('Spammy');

        $this->getJson('/api/v1/fleet/spam')->assertNotFound();

        $response = $this->signedJson('GET', 'api/v1/fleet/spam')->assertOk()->assertJsonPath('total', 2);
        $this->assertEqualsCanonicalizing(['Bot', 'Spammy'], array_column($response->json('data'), 'name'));
        $this->assertSame('Sales pitch', collect($response->json('data'))->firstWhere('name', 'Bot')['spam_reason']);
    }

    public function test_a_site_deletes_only_held_messages_and_their_cvs(): void
    {
        config(['tuxcms.fleet.key' => self::KEY]);
        Storage::fake('local');
        $bot = $this->enquiry('Bot');
        $real = $this->enquiry('Real', 'sent');
        $spammy = $this->application('Spammy');

        // The real enquiry is named too, but it reached the inbox, so it stays.
        $this->signedJson('POST', 'api/v1/fleet/spam/delete', ['enquiries' => [$bot->id, $real->id], 'applications' => [$spammy->id]])
            ->assertOk()->assertJsonPath('deleted', 2);

        $this->assertSame(['Real'], Enquiry::pluck('name')->all());
        $this->assertSame(0, JobApplication::count());
        Storage::disk('local')->assertMissing('job-applications/Spammy.pdf');
    }

    public function test_a_site_deletes_everything_held_at_once(): void
    {
        config(['tuxcms.fleet.key' => self::KEY]);
        Storage::fake('local');
        $this->enquiry('One');
        $this->enquiry('Two');
        $this->enquiry('Real', 'sent');
        $this->application('Spammy');

        $this->signedJson('POST', 'api/v1/fleet/spam/delete-all')->assertOk()->assertJsonPath('deleted', 3);

        $this->assertSame(['Real'], Enquiry::pluck('name')->all());
    }

    // ── On the control panel ─────────────────────────────

    private function panel(): void
    {
        config(['tuxcms.fleet.panel' => true, 'tuxcms.owner_email' => 'owner@example.com']);
        Sanctum::actingAs(User::factory()->role('admin')->create(['email' => 'owner@example.com']));
    }

    public function test_only_the_panels_owner_sees_spam_across_sites(): void
    {
        config(['tuxcms.fleet.panel' => true, 'tuxcms.owner_email' => 'owner@example.com']);
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->getJson('/api/v1/deployments/spam')->assertForbidden();
        $this->postJson('/api/v1/deployments/spam/delete-all', ['everywhere' => true])->assertForbidden();
    }

    public function test_the_panel_gathers_held_spam_from_itself_and_every_site(): void
    {
        $this->panel();
        $this->enquiry('Panel bot');
        $horeb = Deployment::create(['name' => 'Horeb', 'url' => 'https://horeb.test', 'key' => 'tuxfleet_horeb']);
        Deployment::create(['name' => 'Down', 'url' => 'https://down.test', 'key' => 'tuxfleet_down']);
        Http::fake([
            'horeb.test/api/v1/fleet/spam' => Http::response(['data' => [
                ['kind' => 'enquiry', 'id' => 7, 'name' => 'Robertinpum', 'email' => 'r@example.com', 'about' => 'Enquiry', 'message' => 'Sawubona', 'details' => [], 'spam_reason' => 'Sent without opening the form page', 'created_at' => '2030-01-01T00:00:00+00:00'],
            ], 'total' => 6]),
            'down.test/*' => Http::response('', 500),
        ]);

        $response = $this->getJson('/api/v1/deployments/spam')->assertOk();

        $this->assertSame(['Robertinpum', 'Panel bot'], array_column($response->json('data'), 'name'));
        $this->assertSame([$horeb->id, null], array_column($response->json('data'), 'site_id'));
        $sites = collect($response->json('sites'));
        $this->assertSame(6, $sites->firstWhere('name', 'Horeb')['total']);
        $this->assertSame(1, $sites->firstWhere('id', null)['total']);
        $this->assertNotNull($sites->firstWhere('name', 'Down')['error']);
    }

    public function test_the_panel_deletes_chosen_spam_on_each_site_it_belongs_to(): void
    {
        $this->panel();
        $own = $this->enquiry('Panel bot');
        $horeb = Deployment::create(['name' => 'Horeb', 'url' => 'https://horeb.test', 'key' => 'tuxfleet_horeb']);
        Http::fake(['horeb.test/api/v1/fleet/spam/delete' => Http::response(['deleted' => 2])]);

        $this->postJson('/api/v1/deployments/spam/delete', ['items' => [
            ['site_id' => null, 'kind' => 'enquiry', 'id' => $own->id],
            ['site_id' => $horeb->id, 'kind' => 'enquiry', 'id' => 7],
            ['site_id' => $horeb->id, 'kind' => 'application', 'id' => 3],
        ]])->assertOk()->assertJsonPath('deleted', 3)->assertJsonPath('message', 'Deleted 3 held messages.');

        $this->assertSame(0, Enquiry::count());
        Http::assertSent(fn (Request $request) => $request->url() === 'https://horeb.test/api/v1/fleet/spam/delete'
            && $request['enquiries'] === [7] && $request['applications'] === [3]
            && $request->hasHeader('X-Tux-Signature'));
    }

    public function test_deleting_everywhere_carries_on_past_a_site_that_is_down(): void
    {
        $this->panel();
        $this->enquiry('Panel bot');
        Deployment::create(['name' => 'Horeb', 'url' => 'https://horeb.test', 'key' => 'tuxfleet_horeb']);
        Deployment::create(['name' => 'Down', 'url' => 'https://down.test', 'key' => 'tuxfleet_down']);
        Http::fake([
            'horeb.test/api/v1/fleet/spam/delete-all' => Http::response(['deleted' => 5]),
            'down.test/*' => Http::response('', 500),
        ]);

        $response = $this->postJson('/api/v1/deployments/spam/delete-all', ['everywhere' => true])->assertOk()->assertJsonPath('deleted', 6);

        $this->assertCount(1, $response->json('failed'));
        $this->assertStringStartsWith('Down: ', $response->json('failed.0'));
        $this->assertSame(0, Enquiry::count());
    }

    public function test_the_panel_sends_a_held_message_on_after_all(): void
    {
        $this->panel();
        \Illuminate\Support\Facades\Mail::fake();
        \App\Models\Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        $own = $this->enquiry('Real person');
        $horeb = Deployment::create(['name' => 'Horeb', 'url' => 'https://horeb.test', 'key' => 'tuxfleet_horeb']);
        Http::fake(['horeb.test/api/v1/fleet/spam/release' => Http::response(['delivery_status' => 'sent', 'message' => 'Sent to the inbox.'])]);

        $this->postJson('/api/v1/deployments/spam/release', ['site_id' => null, 'kind' => 'enquiry', 'id' => $own->id])
            ->assertOk()->assertJsonPath('delivery_status', 'sent');
        $this->assertSame('sent', $own->fresh()->delivery_status);

        $this->postJson('/api/v1/deployments/spam/release', ['site_id' => $horeb->id, 'kind' => 'enquiry', 'id' => 7])
            ->assertOk()->assertJsonPath('message', 'Sent to the inbox.');
        Http::assertSent(fn (Request $request) => $request->url() === 'https://horeb.test/api/v1/fleet/spam/release' && $request['id'] === 7);
    }
}
