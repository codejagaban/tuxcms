<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * What /up checks in TuxCMS Cloud, for a status page or uptime monitor to
 * watch: the database answers, storage takes writes, and the scheduler has
 * run in the last few minutes (spam pruning and backups depend on it). Any
 * failure makes /up answer 500.
 */
class Health
{
    public const HEARTBEAT = 'tuxcms:scheduler-heartbeat';

    public const SCHEDULER_LATE_AFTER = 300;

    /** Called by the scheduler each minute. */
    public static function beat(): void
    {
        Cache::forever(self::HEARTBEAT, now()->getTimestamp());
    }

    public static function check(): void
    {
        DB::select('select 1');

        if (! is_writable(storage_path('app'))) {
            throw new RuntimeException('Storage cannot be written to.');
        }

        $beat = Cache::get(self::HEARTBEAT);

        if (! $beat || now()->getTimestamp() - (int) $beat > self::SCHEDULER_LATE_AFTER) {
            throw new RuntimeException('The scheduler has not run for over five minutes. Check the cron entry.');
        }
    }
}
