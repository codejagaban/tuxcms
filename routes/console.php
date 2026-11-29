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

// An update the control panel asked for is carried out here, by the site's
// own cron, outside any web request. See App\Services\Fleet\Updater.
Schedule::command('tuxcms:update --queued')
    ->everyMinute()
    ->withoutOverlapping(60);
