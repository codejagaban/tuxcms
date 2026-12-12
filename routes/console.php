<?php

use App\Support\CurrentSite;
use App\Support\Health;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

/*
 * The site's routine jobs. The site itself is built when something is
 * published, not on a timer: nothing is published for a later date.
 *
 * Requires one cron entry on the server:
 *   * * * * * cd /path/to/tuxcms && php artisan schedule:run >> /dev/null 2>&1
 *
 * Each job runs inside the scheduler's own process (Schedule::call), not as
 * a command of its own (Schedule::command): that starts a new process with
 * proc_open, which some shared hosts (Hostinger) switch off, and there the
 * scheduler marks the job done without running it.
 */

// Spam the filter has held is cleared after 30 days so it does not pile up.
Schedule::call(fn () => Artisan::call('spam:prune'))
    ->name('spam:prune')
    ->dailyAt('03:10');

// An update the control panel asked for starts at once in the background
// (App\Services\Fleet\Updater::start). This picks up one that could not
// start, whenever the scheduler next runs; once a day is enough for the cron.
Schedule::call(fn () => Artisan::call('tuxcms:update', ['--queued' => true]))
    ->name('tuxcms:update --queued')
    ->everyMinute()
    ->withoutOverlapping(60);

// TuxCMS Cloud: the database is backed up each night, and the scheduler
// notes each minute that it ran, which /up checks (App\Support\Health).
Schedule::call(fn () => Artisan::call('tuxcms:backup'))
    ->name('tuxcms:backup')
    ->dailyAt('02:30')
    ->when(fn () => CurrentSite::cloud());

Schedule::call(fn () => Health::beat())
    ->name('heartbeat')
    ->everyMinute()
    ->when(fn () => CurrentSite::cloud());
