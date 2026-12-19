<?php

namespace App\Console\Commands;

use App\Models\Site;
use App\Support\SiteImport;
use Illuminate\Console\Command;
use RuntimeException;

/**
 * Brings a site:export file into an empty site on this install. The site's
 * people do not move: accounts belong to the install they were made on.
 */
class ImportSite extends Command
{
    protected $signature = 'site:import
                            {file : An export written by site:export}
                            {--site= : The id of the empty site to fill}
                            {--uploads= : The old install\'s storage/app/public folder}';

    protected $description = 'Fill an empty site from an export file';

    public function handle(): int
    {
        $site = Site::find($this->option('site'));
        if (! $site) {
            $this->error('Say which site to fill with --site.');

            return self::FAILURE;
        }

        $export = json_decode((string) @file_get_contents($this->argument('file')), true);
        if (! is_array($export)) {
            $this->error('That file could not be read as an export.');

            return self::FAILURE;
        }

        if (! $this->option('uploads')) {
            $this->warn('No --uploads folder given: pictures will not come along.');
        }

        try {
            $counts = SiteImport::run($site, $export, $this->option('uploads'));
        } catch (RuntimeException $error) {
            $this->error($error->getMessage());

            return self::FAILURE;
        }

        $this->info("Imported into {$site->name}:");
        foreach (array_filter($counts) as $table => $count) {
            $this->line("  {$count} {$table}");
        }

        return self::SUCCESS;
    }
}
