<?php

namespace Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use Tests\TestCase;

/**
 * The site is built when something is published, never on a timer: nothing
 * publishes on a later date, so a timed build would only rebuild for nothing.
 */
class ScheduleTest extends TestCase
{
    public function test_the_site_is_never_rebuilt_on_a_timer(): void
    {
        $builds = collect(app(Schedule::class)->events())
            ->filter(fn ($event) => str_contains((string) $event->command, 'site:build'));

        $this->assertCount(0, $builds);
    }
}
