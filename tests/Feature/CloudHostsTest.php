<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Post;
use Tests\TestCase;

/** TuxCMS Cloud's own addresses: the API without its /api prefix, and the dashboard. */
class CloudHostsTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.hosts' => ['app' => 'app.tuxcms.test', 'api' => 'api.tuxcms.test']]);
    }

    public function test_the_api_address_serves_the_api_without_its_prefix(): void
    {
        [, $plain] = ApiKey::issue('Website');
        Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'published', 'published_at' => now()->subMinute(), 'content' => 'Hi']);

        $this->withToken($plain)->getJson('http://api.tuxcms.test/v1/public/posts')
            ->assertOk()->assertJsonPath('data.0.slug', 'hello');
        // The usual path still works there.
        $this->withToken($plain)->getJson('http://api.tuxcms.test/api/v1/public/posts')->assertOk();
        $this->getJson('http://api.tuxcms.test/')->assertOk()->assertJsonPath('name', 'TuxCMS API');
        $this->getJson('http://api.tuxcms.test/v1/nothing-here')->assertNotFound();
    }

    public function test_cross_site_requests_are_allowed_on_the_api_address(): void
    {
        $this->call('OPTIONS', 'http://api.tuxcms.test/v1/public/posts', server: [
            'HTTP_ORIGIN' => 'https://example.com',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
        ])->assertHeader('Access-Control-Allow-Origin');
    }

    public function test_the_dashboard_address_opens_the_dashboard(): void
    {
        $this->get('http://app.tuxcms.test/')->assertRedirect('/admin/');
    }

    public function test_other_addresses_are_left_alone(): void
    {
        $this->getJson('http://localhost/v1/public/posts')->assertNotFound();
        $this->get('http://localhost/')->assertNotFound();
    }
}
