<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** An admin makes and deletes API keys in Settings; nobody else can. */
class ApiKeyManagementTest extends TestCase
{
    public function test_only_an_admin_manages_keys(): void
    {
        Sanctum::actingAs(User::factory()->role('editor')->create());

        $this->getJson('/api/v1/api-keys')->assertForbidden();
        $this->postJson('/api/v1/api-keys', ['name' => 'Site'])->assertForbidden();
    }

    public function test_a_new_key_is_shown_once(): void
    {
        $admin = User::factory()->role('admin')->create();
        Sanctum::actingAs($admin);

        $response = $this->postJson('/api/v1/api-keys', ['name' => ' Next.js site ', 'kind' => 'preview'])->assertCreated()
            ->assertJsonPath('data.name', 'Next.js site')
            ->assertJsonPath('data.kind', 'preview')
            ->assertJsonPath('data.requests', 0);
        $plain = $response->json('key');

        $this->assertStringStartsWith('tux_pre_', $plain);
        $this->assertSame($admin->id, ApiKey::first()->created_by);

        // The list never carries the key again, only its start.
        $this->getJson('/api/v1/api-keys')->assertOk()
            ->assertJsonPath('data.0.prefix', substr($plain, 0, 12))
            ->assertJsonPath('data.0.masked', substr($plain, 8, 4).'···'.substr($plain, -4))
            ->assertJsonMissing(['key' => $plain]);
        $this->assertStringNotContainsString($plain, $this->getJson('/api/v1/api-keys')->getContent());
    }

    public function test_a_key_needs_a_name_and_a_known_kind(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->postJson('/api/v1/api-keys', ['name' => ''])->assertJsonValidationErrors('name');
        $this->postJson('/api/v1/api-keys', ['name' => 'Site', 'kind' => 'write'])->assertJsonValidationErrors('kind');
        // The public key is made for the site, never added by hand.
        $this->postJson('/api/v1/api-keys', ['name' => 'Site', 'kind' => 'content'])->assertJsonValidationErrors('kind');
    }

    public function test_deleting_a_key_shuts_its_site_out(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        [$key, $plain] = ApiKey::issue('Old site', ApiKey::PREVIEW);

        $this->deleteJson("/api/v1/api-keys/{$key->id}")->assertOk();

        $this->assertDatabaseCount('api_keys', 0);
        $this->app['auth']->forgetGuards();
        $this->withToken($plain)->getJson('/api/v1/public/site')->assertUnauthorized();
    }

    public function test_the_public_key_is_made_once_and_can_always_be_copied(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $first = $this->getJson('/api/v1/api-keys')->assertOk()->json('public');
        $again = $this->getJson('/api/v1/api-keys')->json('public');

        $this->assertStringStartsWith('tux_pub_', $first['key']);
        $this->assertSame($first['key'], $again['key']);
        $this->assertSame(1, ApiKey::where('kind', ApiKey::CONTENT)->count());
        // It is kept encrypted, never as the key itself.
        $this->assertStringNotContainsString($first['key'], (string) ApiKey::query()->toBase()->value('secret'));

        $this->app['auth']->forgetGuards();
        $this->withToken($first['key'])->getJson('/api/v1/public/site')->assertOk();
    }

    public function test_a_secret_key_is_never_kept(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->postJson('/api/v1/api-keys', ['name' => 'Preview'])->assertCreated()->assertJsonPath('data.kind', 'preview');

        $this->assertNull(ApiKey::where('kind', ApiKey::PREVIEW)->first()->secret);
    }

    public function test_the_public_key_cannot_be_deleted(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $public = ApiKey::publicKey();

        $this->deleteJson("/api/v1/api-keys/{$public->id}")->assertStatus(422);

        $this->assertModelExists($public);
    }
}
