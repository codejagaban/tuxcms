<?php

namespace Tests\Feature;

use App\Support\Health;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** Keeping TuxCMS Cloud running: what /up checks. */
class CloudRunningTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.cloud' => true]);
    }

    public function test_up_fails_when_the_scheduler_has_stopped(): void
    {
        Cache::forget(Health::HEARTBEAT);
        $this->get('/up')->assertStatus(500);

        Health::beat();
        $this->get('/up')->assertOk();

        $this->travel(10)->minutes();
        $this->get('/up')->assertStatus(500);
    }

    public function test_a_self_hosted_install_only_checks_that_it_boots(): void
    {
        config(['tuxcms.cloud' => false]);
        Cache::forget(Health::HEARTBEAT);

        $this->get('/up')->assertOk();
    }
}
