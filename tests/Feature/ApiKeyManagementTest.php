<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\User;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** An admin sees the site's public key in Settings; nobody else can. */
class ApiKeyManagementTest extends TestCase
{
    public function test_only_an_admin_sees_the_key(): void
    {
        Sanctum::actingAs(User::factory()->role('editor')->create());

        $this->getJson('/api/v1/api-keys')->assertForbidden();
    }

    public function test_the_public_key_is_made_once_and_can_always_be_copied(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $first = $this->getJson('/api/v1/api-keys')->assertOk()->json('public');
        $again = $this->getJson('/api/v1/api-keys')->json('public');

        $this->assertStringStartsWith('tux_pub_', $first['key']);
        $this->assertSame($first['key'], $again['key']);
        $this->assertSame(1, ApiKey::count());
        // It is kept encrypted, never as the key itself.
        $this->assertStringNotContainsString($first['key'], (string) ApiKey::query()->toBase()->value('secret'));

        $this->app['auth']->forgetGuards();
        $this->withToken($first['key'])->getJson('/api/v1/public/site')->assertOk();
    }

    public function test_keys_cannot_be_added_or_deleted(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $key = ApiKey::publicKey();

        $this->postJson('/api/v1/api-keys', ['name' => 'Site'])->assertStatus(405);
        $this->deleteJson("/api/v1/api-keys/{$key->id}")->assertNotFound();
        $this->assertModelExists($key);
    }
}
