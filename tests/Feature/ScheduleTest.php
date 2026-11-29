<?php

namespace Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use Tests\TestCase;

/**
 * The site is rebuilt on one timer. A second one would start alongside it
 * whenever their times meet, and the build's own lock would make it fail.
 */
class ScheduleTest extends TestCase
{
    public function test_the_site_is_rebuilt_every_fifteen_minutes_and_nowhere_else(): void
    {
        $builds = collect(app(Schedule::class)->events())
            ->filter(fn ($event) => str_contains((string) $event->command, 'site:build'))
            ->values();

        $this->assertCount(1, $builds);
        $this->assertSame('*/15 * * * *', $builds[0]->expression);
    }
}
