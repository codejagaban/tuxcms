<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use Tests\TestCase;

/** The public content endpoints answer only a request with a live API key. */
class ApiKeyAccessTest extends TestCase
{
    public function test_a_request_without_a_key_is_turned_away(): void
    {
        $this->getJson('/api/v1/public/site')->assertUnauthorized()
            ->assertJsonPath('message', fn ($message) => str_contains($message, 'API key'));
    }

    public function test_a_made_up_key_is_turned_away(): void
    {
        ApiKey::issue('Real');

        $this->withToken('tux_pub_'.str_repeat('x', 40))->getJson('/api/v1/public/site')->assertUnauthorized();
        $this->withToken('not-a-key')->getJson('/api/v1/public/posts')->assertUnauthorized();
    }

    public function test_a_key_gets_in_and_each_use_is_counted(): void
    {
        [$key, $plain] = ApiKey::issue('Next.js site');

        $this->withToken($plain)->getJson('/api/v1/public/posts')->assertOk();
        $this->withToken($plain)->withHeader('Origin', 'https://www.Acme.test')->getJson('/api/v1/public/site')->assertOk();
        // A server build names no site; the last one named is kept.
        $this->withToken($plain)->getJson('/api/v1/public/jobs')->assertOk();

        $key->refresh();
        $this->assertSame(3, $key->requests);
        $this->assertSame('www.acme.test', $key->last_origin);
        $this->assertNotNull($key->last_used_at);
    }

    public function test_the_key_is_found_by_its_hash_and_kept_only_encrypted(): void
    {
        [$key, $plain] = ApiKey::issue('Site');

        $this->assertStringStartsWith('tux_pub_', $plain);
        $this->assertSame(substr($plain, 0, 12), $key->prefix);
        $this->assertSame(hash('sha256', $plain), $key->getAttributes()['hash']);
        $this->assertArrayNotHasKey('hash', $key->toArray());
        $this->assertArrayNotHasKey('secret', $key->toArray());
        $this->assertNotSame($plain, $key->getAttributes()['secret']);
    }

    public function test_a_deleted_key_stops_working(): void
    {
        [$key, $plain] = ApiKey::issue('Old site');
        $key->delete();

        $this->withToken($plain)->getJson('/api/v1/public/site')->assertUnauthorized();
    }

    public function test_an_answer_may_be_kept_for_a_minute_and_checked_by_etag(): void
    {
        [, $plain] = ApiKey::issue('Site');

        $first = $this->withToken($plain)->getJson('/api/v1/public/site')->assertOk();
        $this->assertStringContainsString('max-age=60', $first->headers->get('Cache-Control'));
        $this->assertStringContainsString('private', $first->headers->get('Cache-Control'));
        $etag = $first->headers->get('ETag');
        $this->assertNotEmpty($etag);

        $this->withToken($plain)->withHeader('If-None-Match', $etag)->getJson('/api/v1/public/site')->assertStatus(304);
    }

    public function test_a_turned_away_request_is_not_marked_as_cacheable(): void
    {
        $response = $this->getJson('/api/v1/public/site')->assertUnauthorized();

        $this->assertStringNotContainsString('max-age=60', (string) $response->headers->get('Cache-Control'));
    }
}
