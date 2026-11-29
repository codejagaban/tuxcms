<?php

namespace Tests\Feature;

use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;

class InstallCommandTest extends TestCase
{
    private string $root;

    private string $site;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir().'/tuxinstall-'.uniqid();
        $this->site = $this->root.'/newclient-app';
        File::ensureDirectoryExists($this->site.'/public');
        File::ensureDirectoryExists($this->site.'/storage/app');
        File::ensureDirectoryExists($this->root.'/package/resources/views/site/themes/acme');
        File::ensureDirectoryExists($this->root.'/newclient.com');
        $this->app->setBasePath($this->site);
        $this->app->useStoragePath($this->site.'/storage');
        config(['tuxcms.releases.php' => 'php', 'tuxcms.owner_email' => 'admin@codurou.com']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    public function test_it_sets_up_a_site_from_one_command(): void
    {
        $crontab = null;
        Process::fake([
            '*crontab*-l*' => Process::result("*/5 * * * * cd /home/x/other-app && php artisan schedule:run\n"),
            '*crontab*' => function (PendingProcess $process) use (&$crontab) {
                $crontab = file_get_contents($process->command[1]);

                return Process::result();
            },
            '*' => Process::result(),
        ]);

        $this->artisan('tuxcms:install', [
            '--url' => 'https://newclient.com/',
            '--db-name' => 'acct_newclient',
            '--db-user' => 'acct_newclient',
            '--db-password' => 'p#ss word"1',
            '--package' => $this->root.'/package/acme',
            '--docroot' => $this->root.'/newclient.com',
            '--panel' => 'https://tuxcms.com',
            '--code' => 'join_abc',
            '--no-admin' => true,
        ])->assertFailed();

        File::ensureDirectoryExists($this->root.'/package/acme/resources/views/site/themes/acme');
        $this->artisan('tuxcms:install', [
            '--url' => 'https://newclient.com/',
            '--db-name' => 'acct_newclient',
            '--db-user' => 'acct_newclient',
            '--db-password' => 'p#ss word"1',
            '--package' => $this->root.'/package/acme',
            '--seed' => 'AcmeContentSeeder',
            '--docroot' => $this->root.'/newclient.com',
            '--panel' => 'https://tuxcms.com',
            '--code' => 'join_abc',
            '--no-admin' => true,
        ])->assertSuccessful();

        $env = file_get_contents($this->site.'/.env');
        $this->assertStringContainsString("APP_URL=https://newclient.com\n", $env);
        $this->assertStringContainsString("APP_NAME=Newclient\n", $env);
        $this->assertStringContainsString("DB_DATABASE=acct_newclient\n", $env);
        $this->assertStringContainsString('DB_PASSWORD="p#ss word\"1"', $env);
        $this->assertStringContainsString("SITE_THEME=acme\n", $env);
        $this->assertStringContainsString("TUXCMS_OWNER_EMAIL=admin@codurou.com\n", $env);
        $this->assertStringContainsString("MAIL_MAILER=log\n", $env);

        $ran = [];
        Process::assertRan(function (PendingProcess $process) use (&$ran) {
            if (($process->command[2] ?? null) === 'artisan') {
                $ran[] = $process->command[3];
            }

            return true;
        });
        $this->assertSame(['key:generate', 'migrate', 'storage:link', 'theme:install', 'db:seed', 'config:cache', 'route:cache', 'view:cache', 'site:build', 'fleet:join'], $ran);

        $this->assertTrue(is_link($this->root.'/newclient.com'));
        $this->assertSame($this->site.'/public', readlink($this->root.'/newclient.com'));
        $this->assertStringContainsString('cd /home/x/other-app', $crontab);
        $this->assertStringContainsString('10 3 * * * cd '.$this->site.' && php artisan schedule:run', $crontab);
    }

    public function test_it_will_not_overwrite_a_site_that_is_set_up(): void
    {
        Process::fake();
        file_put_contents($this->site.'/.env', "APP_KEY=base64:abc\n");

        $this->artisan('tuxcms:install', ['--url' => 'https://newclient.com', '--db-name' => 'x', '--db-user' => 'x', '--db-password' => 'x', '--no-admin' => true])
            ->assertFailed();
        $this->assertSame("APP_KEY=base64:abc\n", file_get_contents($this->site.'/.env'));
        Process::assertNothingRan();
    }

    public function test_a_docroot_with_files_in_it_is_left_alone(): void
    {
        Process::fake();
        file_put_contents($this->root.'/newclient.com/index.html', 'old site');

        $this->artisan('tuxcms:install', ['--url' => 'https://newclient.com', '--db-name' => 'x', '--db-user' => 'x', '--db-password' => 'x', '--docroot' => $this->root.'/newclient.com', '--no-cron' => true, '--no-admin' => true])
            ->assertSuccessful();
        $this->assertFalse(is_link($this->root.'/newclient.com'));
        $this->assertSame('old site', file_get_contents($this->root.'/newclient.com/index.html'));
    }
}
