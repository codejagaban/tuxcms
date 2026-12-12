<?php

namespace App\Console\Commands;

use App\Support\CurrentSite;
use App\Support\ThemePackages;
use Illuminate\Console\Command;
use InvalidArgumentException;

/**
 * Installs a client's theme package (a folder like a checkout of
 * horeb-theme) into this site, and keeps a copy so every update re-applies it.
 * Running it again with a newer copy updates the theme in place.
 */
class ThemeInstall extends Command
{
    protected $signature = 'theme:install
                            {path? : The theme package folder (omit with --list)}
                            {--name= : The package\'s name (default: the folder\'s name)}
                            {--list : List the installed theme packages}';

    protected $description = 'Install a theme package, kept across updates';

    public function handle(): int
    {
        // TuxCMS Cloud has no themes and builds no sites: each customer's site
        // is built elsewhere, from the API.
        if (CurrentSite::cloud()) {
            $this->error('TuxCMS Cloud has no themes and builds no sites.');

            return self::FAILURE;
        }

        if ($this->option('list') || ! $this->argument('path')) {
            $names = ThemePackages::installed();
            $this->line($names ? implode("\n", $names) : 'No theme packages installed.');

            return self::SUCCESS;
        }

        try {
            $name = ThemePackages::install($this->argument('path'), $this->option('name'));
        } catch (InvalidArgumentException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        }

        $this->info("Installed the {$name} theme package. It is re-applied on every update.");
        $this->line('Set SITE_THEME if this is the site\'s theme, run php artisan config:cache if the config is cached, then php artisan site:build.');

        return self::SUCCESS;
    }
}
