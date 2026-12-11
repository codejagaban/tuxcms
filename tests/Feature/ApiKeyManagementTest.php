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
            ->assertJsonMissing(['key' => $plain]);
        $this->assertStringNotContainsString($plain, $this->getJson('/api/v1/api-keys')->getContent());
    }

    public function test_a_key_needs_a_name_and_a_known_kind(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->postJson('/api/v1/api-keys', ['name' => ''])->assertJsonValidationErrors('name');
        $this->postJson('/api/v1/api-keys', ['name' => 'Site', 'kind' => 'write'])->assertJsonValidationErrors('kind');
    }

    public function test_deleting_a_key_shuts_its_site_out(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        [$key, $plain] = ApiKey::issue('Old site');

        $this->deleteJson("/api/v1/api-keys/{$key->id}")->assertOk();

        $this->assertDatabaseCount('api_keys', 0);
        $this->app['auth']->forgetGuards();
        $this->withToken($plain)->getJson('/api/v1/public/site')->assertUnauthorized();
    }
}
