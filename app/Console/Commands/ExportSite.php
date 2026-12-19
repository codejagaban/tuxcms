<?php

namespace App\Console\Commands;

use App\Models\Site;
use App\Support\Sites;
use Illuminate\Console\Command;

/**
 * Writes everything a site holds to a JSON file: the first step of moving a
 * site to another install with site:import.
 */
class ExportSite extends Command
{
    protected $signature = 'site:export
                            {file : Where to write the export}
                            {--site= : The id of the site; the install\'s only site when left out}';

    protected $description = 'Write a site\'s content, inbox and settings to a file';

    public function handle(): int
    {
        $site = $this->option('site') ? Site::find($this->option('site')) : Site::query()->orderBy('id')->first();
        if (! $site || (! $this->option('site') && Site::count() > 1)) {
            $this->error('Say which site with --site. This install has: '.Site::query()->orderBy('id')->get()->map(fn (Site $s) => "{$s->id} ({$s->name})")->implode(', ').'.');

            return self::FAILURE;
        }

        $export = Sites::export($site);
        file_put_contents($this->argument('file'), json_encode($export, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));

        $this->info("Exported {$site->name} to {$this->argument('file')}.");
        $this->line('Its uploads are in storage/app/public. Give that folder to site:import with --uploads.');

        return self::SUCCESS;
    }
}
