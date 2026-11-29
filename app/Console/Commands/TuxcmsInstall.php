<?php

namespace App\Console\Commands;

use App\Support\Php;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use RuntimeException;

/**
 * Sets up a new site from a freshly unpacked TuxCMS release:
 *
 *   cd ~ && curl -fsSLO https://github.com/codejagaban/tuxcms/releases/latest/download/tuxcms.zip
 *   unzip -q tuxcms.zip && mv tuxcms newclient-app && cd newclient-app
 *   php artisan tuxcms:install --url=https://newclient.com --docroot=~/newclient.com …
 *
 * It writes .env, makes the app key, migrates, links the uploads, installs
 * the client's theme package (and its starting content), builds the site,
 * points the domain's folder at public/, adds the daily cron line, joins the
 * control panel and makes the overall admin. Anything not given as an option
 * is asked for. Every step after .env runs as its own artisan process, so it
 * reads the new settings.
 */
class TuxcmsInstall extends Command
{
    protected $signature = 'tuxcms:install
                            {--url= : The site\'s public address, such as https://newclient.com}
                            {--name= : The site\'s name (default: from the address)}
                            {--db-name= : MySQL database}
                            {--db-user= : MySQL user}
                            {--db-password= : MySQL password (asked for when left out)}
                            {--db-host=localhost : MySQL host}
                            {--package= : A theme package folder to install, such as a checkout of fine-flow-theme}
                            {--theme= : The site theme (default: the package\'s name, else shopfront)}
                            {--seed= : A seeder that loads starting content, such as FineFlowContentSeeder}
                            {--owner= : The overall admin\'s email (default: TUXCMS_OWNER_EMAIL)}
                            {--mail-host= : SMTP host (default: mail is only logged)}
                            {--mail-port=465 : SMTP port}
                            {--mail-user= : SMTP user, also the From address unless --mail-from is given}
                            {--mail-password= : SMTP password (asked for when --mail-host is given)}
                            {--mail-from= : The From address}
                            {--docroot= : The domain\'s folder, made a link to this app\'s public/}
                            {--panel= : The control panel to join, such as https://tuxcms.com}
                            {--code= : The join code from the panel\'s Add site}
                            {--no-cron : Do not add the daily cron line}
                            {--no-admin : Do not make the overall admin now}
                            {--force : Install over a site that already has an app key}';

    protected $description = 'Set up a new site from an unpacked TuxCMS release';

    public function handle(): int
    {
        $base = base_path();
        $env = $base.'/.env';

        if (is_file($env) && preg_match('/^APP_KEY=\S+/m', (string) file_get_contents($env)) && ! $this->option('force')) {
            $this->error('This site is already set up (.env has an app key). Use --force to set it up again.');

            return self::FAILURE;
        }

        $url = rtrim((string) ($this->option('url') ?: $this->ask('The site\'s public address (https://…)')), '/');
        if (! preg_match('#^https?://[^/\s]+$#', $url)) {
            $this->error("\"{$url}\" is not a site address such as https://newclient.com.");

            return self::FAILURE;
        }

        $host = (string) parse_url($url, PHP_URL_HOST);
        $package = $this->option('package') ? rtrim($this->expand($this->option('package')), '/') : null;
        if ($package && ! is_dir($package)) {
            $this->error("{$package} is not a folder.");

            return self::FAILURE;
        }

        $values = [
            'name' => $this->option('name') ?: ucfirst((string) strtok(preg_replace('/^www\./', '', $host), '.')),
            'url' => $url,
            'db_host' => $this->option('db-host') ?: 'localhost',
            'db_name' => $this->option('db-name') ?: $this->ask('MySQL database'),
            'db_user' => $this->option('db-user') ?: $this->ask('MySQL user'),
            'db_password' => $this->option('db-password') ?? $this->secret('MySQL password'),
            'theme' => $this->option('theme') ?: ($package ? basename($package) : 'shopfront'),
            'owner' => $this->option('owner') ?: config('tuxcms.owner_email'),
        ];

        if ($mailHost = $this->option('mail-host')) {
            $values['mail'] = [
                'host' => $mailHost,
                'port' => $this->option('mail-port') ?: '465',
                'user' => $this->option('mail-user') ?: $this->ask('SMTP user'),
                'password' => $this->option('mail-password') ?? $this->secret('SMTP password'),
                'from' => $this->option('mail-from'),
            ];
        }

        $this->step('Writing .env', fn () => $this->writeEnv($env, $values));

        try {
            $this->artisan('Making the app key', ['key:generate', '--force']);
            $this->artisan('Creating the database tables', ['migrate', '--force']);
            @unlink($base.'/public/storage');
            $this->artisan('Linking the uploads folder', ['storage:link']);

            if ($package) {
                $this->artisan("Installing the {$values['theme']} theme package", ['theme:install', $package, '--name='.$values['theme']]);
            }
            if ($seed = $this->option('seed')) {
                $this->artisan('Loading the starting content', ['db:seed', '--class='.$seed, '--force']);
            }

            $this->artisan('Caching the settings', ['config:cache']);
            $this->artisan('Caching the routes', ['route:cache']);
            $this->artisan('Caching the views', ['view:cache']);
            $this->artisan('Building the site', ['site:build', '--quiet-progress']);
        } catch (RuntimeException $e) {
            $this->error($e->getMessage());
            $this->line('Fix that, then run this again with --force.');

            return self::FAILURE;
        }

        if ($docroot = $this->option('docroot')) {
            $this->step('Pointing '.$docroot.' at public/', fn () => $this->linkDocroot($this->expand($docroot), $base.'/public'));
        }

        if (! $this->option('no-cron')) {
            $this->step('Adding the daily cron line', fn () => $this->addCron($base));
        }

        if ($this->option('panel') && $this->option('code')) {
            try {
                $this->artisan('Joining '.$this->option('panel'), ['fleet:join', $this->option('panel'), $this->option('code'), '--name='.$values['name']]);
            } catch (RuntimeException $e) {
                $this->warn($e->getMessage());
                $this->line('Get a new code from the panel\'s Add site and run php artisan fleet:join later.');
            }
        }

        $this->newLine();
        $this->info("{$values['name']} is set up at {$url}.");

        $create = [Php::binary(), '-q', 'artisan', 'user:create', '--name='.$values['name'], '--email='.$values['owner'], '--role=admin'];
        if (! $this->option('no-admin') && $values['owner'] && $this->input->isInteractive() && Process::isTtySupported()) {
            $this->line("Now make the overall admin, {$values['owner']}; type its password:");
            Process::path($base)->tty()->forever()->run($create);
        } elseif ($values['owner']) {
            $this->line('Make the overall admin when you are ready:');
            $this->line('  '.Php::binary().' -q artisan user:create --name='.escapeshellarg($values['name']).' --email='.$values['owner'].' --role=admin');
        }

        $this->line('Sign in at '.$url.'/admin.');

        return self::SUCCESS;
    }

    private function writeEnv(string $path, array $values): void
    {
        $lines = [
            'APP_NAME' => $values['name'],
            'APP_ENV' => 'production',
            'APP_KEY' => '',
            'APP_DEBUG' => 'false',
            'APP_URL' => $values['url'],
            'SITE_URL' => $values['url'],
            'APP_LOCALE' => 'en',
            'APP_FALLBACK_LOCALE' => 'en',
            'APP_MAINTENANCE_DRIVER' => 'file',
            'BCRYPT_ROUNDS' => '12',
            'LOG_CHANNEL' => 'stack',
            'LOG_STACK' => 'single',
            'LOG_LEVEL' => 'warning',
            'DB_CONNECTION' => 'mysql',
            'DB_HOST' => $values['db_host'],
            'DB_PORT' => '3306',
            'DB_DATABASE' => $values['db_name'],
            'DB_USERNAME' => $values['db_user'],
            'DB_PASSWORD' => $values['db_password'],
            'SESSION_DRIVER' => 'database',
            'SESSION_LIFETIME' => '120',
            'FILESYSTEM_DISK' => 'public',
            'QUEUE_CONNECTION' => 'sync',
            'CACHE_STORE' => 'database',
            'SITE_THEME' => $values['theme'],
            'TUXCMS_OWNER_EMAIL' => $values['owner'],
            'TUXCMS_FLEET_KEY' => '',
            'TUXCMS_FLEET_PANEL' => 'false',
        ];

        if ($mail = $values['mail'] ?? null) {
            $lines += [
                'MAIL_MAILER' => 'smtp',
                'MAIL_SCHEME' => (string) $mail['port'] === '465' ? 'smtps' : 'smtp',
                'MAIL_HOST' => $mail['host'],
                'MAIL_PORT' => (string) $mail['port'],
                'MAIL_USERNAME' => $mail['user'],
                'MAIL_PASSWORD' => $mail['password'],
                'MAIL_FROM_ADDRESS' => $mail['from'] ?: $mail['user'],
                'MAIL_FROM_NAME' => $values['name'],
            ];
        } else {
            $lines['MAIL_MAILER'] = 'log';
        }

        $text = collect($lines)->map(fn ($value, $key) => $key.'='.$this->envValue((string) $value))->implode("\n");
        file_put_contents($path, $text."\n");
        @chmod($path, 0600);
    }

    /** A .env value, quoted when it holds anything a bare value cannot. */
    private function envValue(string $value): string
    {
        if ($value === '' || preg_match('/^[A-Za-z0-9_.:\/@+-]+$/', $value)) {
            return $value;
        }

        return '"'.str_replace(['\\', '"', '$'], ['\\\\', '\\"', '\\$'], $value).'"';
    }

    private function linkDocroot(string $docroot, string $public): void
    {
        if (is_link($docroot)) {
            unlink($docroot);
        } elseif (is_dir($docroot)) {
            if (count(array_diff(scandir($docroot) ?: [], ['.', '..'])) > 0) {
                throw new RuntimeException("{$docroot} is not empty, so it was left alone. Empty it, then point it at {$public} yourself.");
            }
            rmdir($docroot);
        } elseif (file_exists($docroot)) {
            throw new RuntimeException("{$docroot} is a file, so it was left alone.");
        }

        File::ensureDirectoryExists(dirname($docroot));
        if (! symlink($public, $docroot)) {
            throw new RuntimeException("Could not make {$docroot} a link to {$public}.");
        }
    }

    /**
     * Adds `schedule:run` for this app once a day, keeping every other line.
     * The crontab is written to a file and loaded from it: piping `crontab -l`
     * straight back into `crontab -` can empty it on some hosts.
     */
    private function addCron(string $base): void
    {
        $current = Process::run(['crontab', '-l']);
        $existing = $current->successful() ? $current->output() : '';

        if (str_contains($existing, 'cd '.$base.' && ')) {
            $this->line('    already there');

            return;
        }

        $line = '10 3 * * * cd '.$base.' && '.Php::binary().' artisan schedule:run >> /dev/null 2>&1';
        $file = storage_path('app/crontab-'.uniqid().'.txt');
        file_put_contents($file, rtrim($existing)."\n".$line."\n");

        try {
            $result = Process::run(['crontab', $file]);
            if ($result->failed()) {
                throw new RuntimeException('Could not add the cron line ('.trim($result->errorOutput()).'). Add it in cPanel: '.$line);
            }
        } finally {
            @unlink($file);
        }
    }

    private function artisan(string $label, array $arguments): void
    {
        $this->line("  {$label}…");
        $result = Process::path(base_path())->timeout(900)->run([Php::binary(), '-q', 'artisan', ...$arguments]);

        if ($result->failed()) {
            $output = trim($result->errorOutput() ?: $result->output());
            throw new RuntimeException("{$label} failed".($output ? ":\n".mb_substr($output, -1200) : '.'));
        }
    }

    private function step(string $label, callable $work): void
    {
        $this->line("  {$label}…");

        try {
            $work();
        } catch (RuntimeException $e) {
            $this->warn('    '.$e->getMessage());
        }
    }

    private function expand(string $path): string
    {
        return str_starts_with($path, '~/') ? rtrim((string) getenv('HOME'), '/').substr($path, 1) : $path;
    }
}
