<?php

namespace Tests\Feature;

use App\Models\Deployment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FleetPanelTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        config(['tuxcms.fleet.panel' => true, 'tuxcms.owner_email' => 'owner@example.com']);
        $this->owner = User::factory()->role('admin')->create(['email' => 'owner@example.com']);
        Sanctum::actingAs($this->owner);
    }

    private function fakeSite(): void
    {
        Http::fake([
            'crystal.test/api/v1/fleet/status' => Http::response(['data' => ['name' => 'Crystal', 'release' => 'abc123 2026-11-29', 'pages' => 7]]),
            'crystal.test/api/v1/fleet/entry' => Http::response(['data' => ['url' => 'https://crystal.test/admin/enter#code=xyz', 'created_owner' => false]]),
            'down.test/*' => Http::response('', 404),
        ]);
    }

    private function add(string $url = 'https://crystal.test/'): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/v1/deployments', ['name' => 'Crystal', 'url' => $url, 'key' => 'tuxfleet_crystal']);
    }

    public function test_the_owner_adds_a_site_once_the_panel_can_reach_it(): void
    {
        $this->fakeSite();

        $this->add()->assertCreated()
            ->assertJsonPath('data.url', 'https://crystal.test')
            ->assertJsonPath('data.status.pages', 7)
            ->assertJsonMissingPath('data.key');

        Http::assertSent(fn (Request $request) => $request->hasHeader('X-Tux-Signature') && $request->hasHeader('X-Tux-Timestamp'));
        $this->assertSame('tuxfleet_crystal', Deployment::first()->key);
        $this->assertNotSame('tuxfleet_crystal', Deployment::query()->toBase()->value('key'));

        $this->add()->assertJsonValidationErrors('url');
        $this->add('https://down.test')->assertJsonValidationErrors('url');
    }

    public function test_a_check_keeps_the_failure_and_the_last_good_status(): void
    {
        $this->fakeSite();
        $this->add()->assertCreated();
        $deployment = Deployment::first();
        $deployment->update(['url' => 'https://down.test']);

        $this->postJson("/api/v1/deployments/{$deployment->id}/check")->assertOk()
            ->assertJsonPath('data.status.name', 'Crystal')
            ->assertJsonPath('data.error', fn ($error) => str_contains($error, 'turned the panel away'));
    }

    public function test_enter_hands_back_the_sites_sign_in_link(): void
    {
        $this->fakeSite();
        $this->add()->assertCreated();

        $this->postJson('/api/v1/deployments/'.Deployment::first()->id.'/enter')->assertOk()
            ->assertJsonPath('data.url', 'https://crystal.test/admin/enter#code=xyz');
    }

    public function test_only_the_overall_admin_of_the_panel_sees_deployments(): void
    {
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.manages_deployments', true);

        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->getJson('/api/v1/deployments')->assertForbidden();
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.manages_deployments', false);

        config(['tuxcms.fleet.panel' => false]);
        Sanctum::actingAs($this->owner);
        $this->getJson('/api/v1/deployments')->assertNotFound();
    }

    public function test_the_people_of_a_site_are_managed_through_the_panel(): void
    {
        $this->fakeSite();
        $this->add()->assertCreated();
        $id = Deployment::first()->id;

        Http::fake([
            'crystal.test/api/v1/fleet/users' => Http::response(['data' => [['id' => 9, 'name' => 'Ada', 'role' => 'author']], 'roles' => []]),
            'crystal.test/api/v1/fleet/users/1' => Http::response(['message' => 'The overall admin is always an admin.', 'errors' => ['role' => ['The overall admin is always an admin.']]], 422),
        ]);

        $this->getJson("/api/v1/deployments/{$id}/users")->assertOk()->assertJsonPath('data.0.name', 'Ada');
        $this->putJson("/api/v1/deployments/{$id}/users/1", ['role' => 'viewer', 'ignored' => 'x'])->assertJsonValidationErrors('role');

        Http::assertSent(fn (Request $request) => $request->method() === 'PUT'
            && $request->body() === '{"role":"viewer"}'
            && $request->hasHeader('X-Tux-Signature'));
    }

    public function test_everyone_lists_the_panels_people_and_each_sites(): void
    {
        $this->fakeSite();
        $this->add()->assertCreated();
        $this->add('https://down.test')->assertJsonValidationErrors('url');
        Deployment::create(['name' => 'Down', 'url' => 'https://down.test', 'key' => 'tuxfleet_down']);

        Http::fake([
            'crystal.test/api/v1/fleet/users' => Http::response(['data' => [['id' => 9, 'name' => 'Ada', 'email' => 'ada@crystal.test', 'role' => 'author', 'is_owner' => false]]]),
            'down.test/*' => Http::response('', 404),
        ]);

        $response = $this->getJson('/api/v1/deployments/people')->assertOk()->assertJsonCount(4, 'roles');
        $this->assertSame(['owner@example.com', 'ada@crystal.test'], array_column($response->json('data'), 'email'));
        $this->assertSame([null, Deployment::where('name', 'Crystal')->value('id')], array_column($response->json('data'), 'site_id'));
        $this->assertNotNull(collect($response->json('sites'))->firstWhere('name', 'Down')['error']);
    }

    public function test_a_site_joins_with_a_one_time_code(): void
    {
        $this->fakeSite();
        $code = $this->postJson('/api/v1/deployments/join-code')->assertCreated()
            ->assertJsonPath('data.command', fn ($command) => str_starts_with($command, 'php artisan fleet:join '))
            ->json('data.code');
        Sanctum::actingAs(User::factory()->role('viewer')->create());

        $this->postJson('/api/v1/fleet/join', ['code' => 'join_wrong', 'url' => 'https://crystal.test', 'name' => 'Crystal', 'key' => 'tuxfleet_c'])
            ->assertUnprocessable();
        $this->postJson('/api/v1/fleet/join', ['code' => $code, 'url' => 'https://down.test', 'name' => 'Down', 'key' => 'tuxfleet_d'])
            ->assertUnprocessable()->assertJsonPath('message', fn ($m) => str_contains($m, 'could not reach'));
        $this->assertDatabaseMissing('deployments', ['url' => 'https://down.test']);

        $this->postJson('/api/v1/fleet/join', ['code' => $code, 'url' => 'https://crystal.test/', 'name' => 'Crystal', 'key' => 'tuxfleet_c'])
            ->assertCreated()->assertJsonPath('data.url', 'https://crystal.test');
        $this->assertSame('tuxfleet_c', Deployment::where('url', 'https://crystal.test')->first()->key);

        $this->postJson('/api/v1/fleet/join', ['code' => $code, 'url' => 'https://crystal.test', 'name' => 'Again', 'key' => 'tuxfleet_c'])
            ->assertUnprocessable();
    }

    public function test_only_the_panels_owner_gets_join_codes(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->postJson('/api/v1/deployments/join-code')->assertForbidden();
    }

    public function test_the_owner_asks_a_site_or_the_panel_itself_to_update(): void
    {
        \Illuminate\Support\Facades\Process::fake();
        $this->fakeSite();
        $this->add()->assertCreated();
        Http::fake(['crystal.test/api/v1/fleet/update' => Http::response(['data' => ['status' => 'queued']], 202)]);

        $this->postJson('/api/v1/deployments/'.Deployment::first()->id.'/upgrade')->assertStatus(202);
        Http::assertSent(fn (Request $request) => $request->url() === 'https://crystal.test/api/v1/fleet/update' && $request->hasHeader('X-Tux-Signature'));

        $this->postJson('/api/v1/deployments/self-update')->assertStatus(202)->assertJsonPath('data.status', 'queued');
        $this->assertTrue(app(\App\Services\Fleet\Updater::class)->requested());
    }

    public function test_one_request_updates_every_site_that_is_behind(): void
    {
        \Illuminate\Support\Facades\Process::fake();
        config(['tuxcms.releases.repository' => 'acme/tuxcms']);
        $status = fn (string $release, array $more = []) => Http::response(['data' => ['name' => 'Site', 'release' => $release] + $more]);
        Http::fake([
            'api.github.com/repos/acme/tuxcms/releases/latest' => Http::response(['tag_name' => 'release-new1234', 'assets' => [
                ['name' => 'tuxcms-new1234.zip', 'browser_download_url' => 'https://example.test/tuxcms-new1234.zip'],
                ['name' => 'tuxcms-new1234.zip.sha256', 'browser_download_url' => 'https://example.test/tuxcms-new1234.zip.sha256'],
            ]]),
            'behind.test/api/v1/fleet/status' => $status('old1111 2026-11-29'),
            'current.test/api/v1/fleet/status' => $status('new1234 2026-12-06'),
            'busy.test/api/v1/fleet/status' => $status('old1111 2026-11-29', ['update' => ['status' => 'running', 'message' => 'Updating.']]),
            'stuck.test/api/v1/fleet/status' => $status('old1111 2026-11-29'),
            'behind.test/api/v1/fleet/update' => Http::response(['data' => ['status' => 'queued']], 202),
            'stuck.test/api/v1/fleet/update' => Http::response(['message' => 'This site cannot update itself.'], 422),
        ]);
        foreach (['behind', 'current', 'busy', 'stuck'] as $name) {
            $this->postJson('/api/v1/deployments', ['name' => ucfirst($name), 'url' => "https://{$name}.test", 'key' => 'tuxfleet_'.$name])->assertCreated();
        }

        $this->postJson('/api/v1/deployments/upgrade')->assertStatus(202)
            ->assertJsonCount(4, 'data')
            ->assertJsonPath('asked', ['Behind'])
            ->assertJsonPath('failed.0.name', 'Stuck')
            ->assertJsonPath('failed.0.message', 'This site cannot update itself.')
            ->assertJsonCount(1, 'failed')
            // The panel runs an older commit than the release too, so it goes last.
            ->assertJsonPath('panel.status', 'queued');
        $this->assertTrue(app(\App\Services\Fleet\Updater::class)->requested());

        // Only those behind were asked: not the one up to date, nor the one already at it.
        Http::assertSentCount(1 + 4 + 2 + 1);
        Http::assertNotSent(fn (Request $request) => in_array($request->url(), ['https://current.test/api/v1/fleet/update', 'https://busy.test/api/v1/fleet/update'], true));
    }

    public function test_updating_everything_is_for_the_owner_and_does_nothing_when_all_are_current(): void
    {
        \Illuminate\Support\Facades\Process::fake();
        config(['tuxcms.releases.repository' => 'acme/tuxcms']);
        // The latest release is the one this panel and its site already run.
        $commit = app(\App\Services\Fleet\Updater::class)->current();
        Http::fake([
            'api.github.com/*' => Http::response(['tag_name' => 'release-'.$commit, 'assets' => [
                ['name' => "tuxcms-{$commit}.zip", 'browser_download_url' => 'https://example.test/tuxcms.zip'],
                ['name' => "tuxcms-{$commit}.zip.sha256", 'browser_download_url' => 'https://example.test/tuxcms.zip.sha256'],
            ]]),
            'crystal.test/api/v1/fleet/status' => Http::response(['data' => ['name' => 'Crystal', 'release' => $commit.' 2026-11-29']]),
        ]);
        $this->add()->assertCreated();

        $this->postJson('/api/v1/deployments/upgrade')->assertOk()
            ->assertJsonPath('asked', [])->assertJsonPath('failed', [])->assertJsonPath('panel', null);
        $this->assertFalse(app(\App\Services\Fleet\Updater::class)->requested());

        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->postJson('/api/v1/deployments/upgrade')->assertForbidden();
    }

    public function test_the_list_carries_the_panels_own_figures(): void
    {
        $this->getJson('/api/v1/deployments')->assertOk()
            ->assertJsonPath('panel.status.people', 1)
            ->assertJsonPath('panel.status.owner', 'owner@example.com')
            ->assertJsonStructure(['panel' => ['status' => ['name', 'url', 'pages', 'posts', 'enquiries_this_month', 'unpublished_changes']]]);
    }
}
