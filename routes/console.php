<?php

use Illuminate\Support\Facades\Schedule;

/*
 * The site's routine jobs. The site itself is built when something is
 * published, not on a timer: nothing is published for a later date.
 *
 * Requires one cron entry on the server:
 *   * * * * * cd /path/to/tuxcms && php artisan schedule:run >> /dev/null 2>&1
 */

// Spam the filter has held is cleared after 30 days so it does not pile up.
Schedule::command('spam:prune')->dailyAt('03:10');

// An update the control panel asked for starts at once in the background
// (App\Services\Fleet\Updater::start). This picks up one that could not
// start, whenever the scheduler next runs; once a day is enough for the cron.
Schedule::command('tuxcms:update --queued')
    ->everyMinute()
    ->withoutOverlapping(60);
