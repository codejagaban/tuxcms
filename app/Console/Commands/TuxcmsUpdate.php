<?php

namespace App\Console\Commands;

use App\Services\Fleet\Updater;
use Illuminate\Console\Command;

/**
 * Updates this site to the latest TuxCMS release. The scheduler runs it with
 * --queued every minute, so an update asked for from the control panel is
 * carried out by the site's own cron; see App\Services\Fleet\Updater.
 */
class TuxcmsUpdate extends Command
{
    protected $signature = 'tuxcms:update
                            {--queued : Only update if the control panel asked for it}
                            {--check : Say which release this site runs and which is the latest}';

    protected $description = 'Update this site to the latest TuxCMS release';

    public function handle(Updater $updater): int
    {
        if ($this->option('check')) {
            $latest = $updater->latest(fresh: true);
            $this->line('This site runs '.$updater->current().'.');
            $this->line($latest ? "The latest release is {$latest['commit']} ({$latest['published_at']})." : 'Could not find the latest release.');

            return self::SUCCESS;
        }

        $state = $updater->run(onlyIfRequested: (bool) $this->option('queued'));

        if ($state === null) {
            return self::SUCCESS;
        }

        $this->line($state['message']);

        return $state['status'] === 'failed' ? self::FAILURE : self::SUCCESS;
    }
}
