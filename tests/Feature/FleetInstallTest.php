<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Access;
use App\Support\Fleet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FleetInstallTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'tuxfleet_test-key';

    protected function setUp(): void
    {
        parent::setUp();
        config(['tuxcms.fleet.key' => self::KEY, 'tuxcms.owner_email' => 'owner@example.com']);
    }

    // getJson and postJson send "[]" as the body, so that is what is signed.
    private function signed(string $method, string $path, string $key = self::KEY, ?int $at = null): array
    {
        $at ??= time();

        $nonce = bin2hex(random_bytes(8));

        return ['X-Tux-Timestamp' => (string) $at, 'X-Tux-Nonce' => $nonce, 'X-Tux-Signature' => Fleet::sign($key, $method, $path, '[]', $at, $nonce)];
    }

    public function test_the_panel_reads_the_status_with_a_signed_request(): void
    {
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status'))
            ->assertOk()
            ->assertJsonPath('data.owner', 'owner@example.com')
            ->assertJsonPath('data.owner_signed_up', false)
            ->assertJsonStructure(['data' => ['name', 'url', 'release', 'php', 'last_published_at', 'pages', 'posts', 'people']]);
    }

    public function test_the_status_reports_how_each_api_key_is_used_but_never_the_key(): void
    {
        [$used, $plain] = \App\Models\ApiKey::issue('Next.js site');
        $used->recordUse('www.acme.test');
        \App\Models\ApiKey::issue('Unused');

        $response = $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status'))->assertOk()
            ->assertJsonCount(2, 'data.api_keys')
            ->assertJsonPath('data.api_keys.0.name', 'Next.js site')
            ->assertJsonPath('data.api_keys.0.requests', 1)
            ->assertJsonPath('data.api_keys.0.last_origin', 'www.acme.test')
            ->assertJsonPath('data.api_keys.1.name', 'Unused')
            ->assertJsonPath('data.api_keys.1.last_used_at', null);

        $this->assertStringNotContainsString($plain, $response->getContent());
        $this->assertStringNotContainsString('prefix', $response->getContent());
        $this->assertStringNotContainsString('secret', $response->getContent());
    }

    public function test_an_unsigned_wrong_old_or_repeated_request_finds_nothing(): void
    {
        $this->getJson('/api/v1/fleet/status')->assertNotFound();
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status', 'tuxfleet_other'))->assertNotFound();
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status', at: time() - 3600))->assertNotFound();
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/entry'))->assertNotFound();

        $headers = $this->signed('GET', 'api/v1/fleet/status');
        $this->getJson('/api/v1/fleet/status', $headers)->assertOk();
        $this->getJson('/api/v1/fleet/status', $headers)->assertNotFound();

        // Two requests in the same second are both answered.
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status'))->assertOk();
        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status'))->assertOk();
    }

    public function test_an_install_with_no_key_has_no_fleet_endpoints(): void
    {
        config(['tuxcms.fleet.key' => null]);

        $this->getJson('/api/v1/fleet/status', $this->signed('GET', 'api/v1/fleet/status'))->assertNotFound();
    }

    public function test_entry_makes_the_overall_admin_and_signs_them_in_once(): void
    {
        $url = $this->postJson('/api/v1/fleet/entry', [], $this->signed('POST', 'api/v1/fleet/entry'))
            ->assertOk()->assertJsonPath('data.created_owner', true)->json('data.url');

        $owner = User::where('email', 'owner@example.com')->firstOrFail();
        $this->assertSame('admin', Access::roleOf($owner));
        $this->assertStringContainsString('/admin/enter#code=', $url);

        $code = substr($url, strpos($url, '#code=') + 6);
        $token = $this->postJson('/api/v1/auth/enter', ['code' => $code])
            ->assertOk()->assertJsonPath('data.email', 'owner@example.com')->json('token');

        $this->postJson('/api/v1/auth/enter', ['code' => $code])->assertUnauthorized();
        $this->withToken($token)->getJson('/api/v1/users')->assertOk();
    }

    public function test_entry_reuses_an_existing_owner(): void
    {
        User::factory()->role('editor')->create(['email' => 'Owner@Example.com']);

        $this->postJson('/api/v1/fleet/entry', [], $this->signed('POST', 'api/v1/fleet/entry'))
            ->assertOk()->assertJsonPath('data.created_owner', false);
        $this->assertSame(1, User::whereRaw('lower(email) = ?', ['owner@example.com'])->count());
    }

    public function test_fleet_key_writes_a_key_once(): void
    {
        $dir = sys_get_temp_dir().'/tuxfleet-'.uniqid();
        mkdir($dir);
        file_put_contents($dir.'/.env', "APP_NAME=Test\n");
        $this->app->useEnvironmentPath($dir);
        config(['tuxcms.fleet.key' => null]);

        try {
            $this->artisan('fleet:key')->assertSuccessful();
            $this->assertMatchesRegularExpression('/^TUXCMS_FLEET_KEY=tuxfleet_[A-Za-z0-9_-]{40,}$/m', file_get_contents($dir.'/.env'));

            config(['tuxcms.fleet.key' => 'tuxfleet_set']);
            $this->artisan('fleet:key')->assertFailed();
        } finally {
            @unlink($dir.'/.env');
            @rmdir($dir);
        }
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

    public function test_the_panel_manages_the_people_here_by_the_same_rules(): void
    {
        $owner = User::factory()->role('admin')->create(['email' => 'owner@example.com']);

        $id = $this->signedJson('POST', 'api/v1/fleet/users', [
            'name' => 'Ada', 'email' => 'ada@example.com', 'password' => 'a-long-password', 'role' => 'author',
        ])->assertCreated()->assertJsonPath('data.role', 'author')->json('data.id');

        $this->signedJson('GET', 'api/v1/fleet/users')->assertOk()->assertJsonCount(2, 'data');
        $this->signedJson('PUT', "api/v1/fleet/users/{$id}", ['role' => 'editor'])->assertOk()->assertJsonPath('data.role', 'editor');
        $this->signedJson('PUT', "api/v1/fleet/users/{$owner->id}", ['role' => 'viewer'])->assertJsonValidationErrors('role');
        $this->signedJson('DELETE', "api/v1/fleet/users/{$owner->id}")->assertJsonValidationErrors('user');
        // The panel is run by the overall admin, so it may set any password, theirs too.
        $this->signedJson('PUT', "api/v1/fleet/users/{$owner->id}", ['password' => 'a-new-long-password'])->assertOk();
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('a-new-long-password', $owner->fresh()->password));
        $this->signedJson('DELETE', "api/v1/fleet/users/{$id}")->assertOk();

        $this->postJson('/api/v1/fleet/users', ['name' => 'X'])->assertNotFound();
    }

    public function test_fleet_join_makes_a_key_and_hands_it_to_the_panel(): void
    {
        $dir = sys_get_temp_dir().'/tuxjoin-'.uniqid();
        mkdir($dir);
        file_put_contents($dir.'/.env', "APP_NAME=Test\n");
        $this->app->useEnvironmentPath($dir);
        config(['tuxcms.fleet.key' => null, 'app.url' => 'https://site.example']);
        \Illuminate\Support\Facades\Http::fake(['panel.example/api/v1/fleet/join' => \Illuminate\Support\Facades\Http::response(['data' => ['name' => 'Site', 'url' => 'https://site.example']], 201)]);

        try {
            $this->artisan('fleet:join', ['panel' => 'https://panel.example/', 'code' => 'join_abc'])->assertSuccessful();

            $key = config('tuxcms.fleet.key');
            $this->assertStringStartsWith('tuxfleet_', $key);
            $this->assertStringContainsString("TUXCMS_FLEET_KEY={$key}", file_get_contents($dir.'/.env'));
            \Illuminate\Support\Facades\Http::assertSent(fn ($request) => $request->url() === 'https://panel.example/api/v1/fleet/join'
                && $request['code'] === 'join_abc' && $request['key'] === $key && $request['url'] === 'https://site.example');
        } finally {
            @unlink($dir.'/.env');
            @rmdir($dir);
        }
    }
}
