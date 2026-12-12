<?php

namespace App\Console\Commands;

use App\Models\Site;
use App\Support\EdgeCache;
use Illuminate\Console\Command;

/**
 * TuxCMS Cloud: stops a site's API and dashboard, for spam or abuse, and
 * keeps its content. --lift lets it answer again.
 */
class SuspendSite extends Command
{
    protected $signature = 'site:suspend {site : The site\'s id} {--lift : Lift the suspension}';

    protected $description = 'Suspend a site, or lift its suspension';

    public function handle(): int
    {
        $site = Site::find($this->argument('site'));

        if (! $site) {
            $this->error('There is no site with that id.');

            return self::FAILURE;
        }

        $site->forceFill(['suspended_at' => $this->option('lift') ? null : now()])->save();
        EdgeCache::forget($site->id);
        $this->info($this->option('lift') ? "{$site->name} answers again." : "{$site->name} is suspended.");

        return self::SUCCESS;
    }
}
