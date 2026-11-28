<?php

namespace App\Console\Commands;

use App\Support\Fleet;
use Illuminate\Console\Command;

/**
 * Makes this install's fleet key, the secret the control panel signs its
 * requests with, and writes it to .env as TUXCMS_FLEET_KEY. Paste the key it
 * prints into the panel when you add this deployment.
 */
class FleetKey extends Command
{
    protected $signature = 'fleet:key
                            {--show : Print the current key instead of making one}
                            {--force : Replace a key that is already set}';

    protected $description = 'Make the key the control panel uses to manage this install';

    public function handle(): int
    {
        if ($this->option('show')) {
            if (! Fleet::key()) {
                $this->error('No fleet key is set. Run php artisan fleet:key to make one.');

                return self::FAILURE;
            }
            $this->line(Fleet::key());

            return self::SUCCESS;
        }

        if (Fleet::key() && ! $this->option('force')) {
            $this->error('A fleet key is already set. Replacing it cuts this install off from the panel until you paste the new one there; use --force to do it.');

            return self::FAILURE;
        }

        $key = Fleet::newKey();
        $env = app()->environmentFilePath();

        if (! is_file($env) || ! is_writable($env)) {
            $this->warn('.env is not writable here. Add this line to it yourself:');
            $this->line("TUXCMS_FLEET_KEY={$key}");

            return self::SUCCESS;
        }

        $contents = (string) file_get_contents($env);
        $line = "TUXCMS_FLEET_KEY={$key}";
        $contents = preg_match('/^TUXCMS_FLEET_KEY=.*$/m', $contents)
            ? preg_replace('/^TUXCMS_FLEET_KEY=.*$/m', $line, $contents)
            : rtrim($contents)."\n{$line}\n";
        file_put_contents($env, $contents);

        $this->info('Fleet key written to .env. Paste it into the control panel when you add this site:');
        $this->line($key);
        $this->newLine();
        $this->line('If the config is cached, run php artisan config:cache again.');

        return self::SUCCESS;
    }
}
