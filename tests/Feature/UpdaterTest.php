<?php

namespace Tests\Feature;

use App\Services\Fleet\Updater;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Process\PendingProcess;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Tests\TestCase;
use ZipArchive;

class UpdaterTest extends TestCase
{
    use RefreshDatabase;

    private string $root;

    private string $site;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir().'/tuxupdate-'.uniqid();
        $this->site = $this->root.'/site-app';

        // The live app: its own .env, an upload, a theme package and a release.
        File::ensureDirectoryExists($this->site.'/storage/app/public');
        File::ensureDirectoryExists($this->site.'/storage/app/theme-packages/acme/public/themes/acme');
        file_put_contents($this->site.'/.env', "APP_KEY=secret\n");
        file_put_contents($this->site.'/RELEASE', "old11111 2026-11-01\n");
        file_put_contents($this->site.'/storage/app/public/photo.jpg', 'photo');
        file_put_contents($this->site.'/storage/app/theme-packages/acme/public/themes/acme/site.css', 'acme');

        $this->app->setBasePath($this->site);
        $this->app->useStoragePath($this->site.'/storage');
        config(['tuxcms.releases.repository' => 'acme/tuxcms', 'tuxcms.releases.php' => 'php']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    private function release(string $commit = 'new22222', ?string $sum = null): void
    {
        $zip = $this->root."/tuxcms-{$commit}.zip";
        $archive = new ZipArchive;
        $archive->open($zip, ZipArchive::CREATE);
        $archive->addFromString('tuxcms/artisan', '<?php');
        $archive->addFromString('tuxcms/RELEASE', "{$commit} 2026-11-29\n");
        $archive->addFromString('tuxcms/storage/app/.gitignore', '*');
        $archive->addFromString('tuxcms/public/index.php', '<?php');
        $archive->close();

        Http::fake([
            'api.github.com/repos/acme/tuxcms/releases/latest' => Http::response([
                'tag_name' => "release-{$commit}",
                'published_at' => '2026-11-29T10:00:00Z',
                'assets' => [
                    ['name' => "tuxcms-{$commit}.zip", 'browser_download_url' => "https://dl.test/tuxcms-{$commit}.zip"],
                    ['name' => "tuxcms-{$commit}.zip.sha256", 'browser_download_url' => "https://dl.test/tuxcms-{$commit}.zip.sha256"],
                ],
            ]),
            "dl.test/tuxcms-{$commit}.zip" => Http::response(file_get_contents($zip)),
            "dl.test/tuxcms-{$commit}.zip.sha256" => Http::response(($sum ?? hash_file('sha256', $zip))."  tuxcms-{$commit}.zip\n"),
        ]);
    }

    public function test_it_swaps_in_the_new_release_with_the_sites_own_files(): void
    {
        $this->release();
        Process::fake();
        $updater = app(Updater::class);
        $updater->request();

        $state = $updater->run(onlyIfRequested: true);

        $this->assertSame('done', $state['status'], $state['message']);
        $this->assertSame("new22222 2026-11-29\n", file_get_contents($this->site.'/RELEASE'));
        $this->assertSame("APP_KEY=secret\n", file_get_contents($this->site.'/.env'));
        $this->assertSame('photo', file_get_contents($this->site.'/storage/app/public/photo.jpg'));
        $this->assertSame('acme', file_get_contents($this->site.'/public/themes/acme/site.css'));
        // The old release is deleted once the new one has passed every step.
        $this->assertDirectoryDoesNotExist($this->site.'.previous');
        $this->assertDirectoryDoesNotExist($this->site.'.next');
        Process::assertRan(fn (PendingProcess $process) => $process->command === ['php', '-q', 'artisan', 'migrate', '--force'] && $process->path === $this->site);
        Process::assertRan(fn (PendingProcess $process) => $process->command === ['php', '-q', 'artisan', 'site:build', '--quiet-progress']);
        // storage:link made no link (as where symlink() is switched off), so ln did.
        Process::assertRan(fn (PendingProcess $process) => $process->command === ['ln', '-s', '../storage/app/public', 'public/storage'] && $process->path === $this->site);
        $this->assertFalse($updater->requested());
    }

    public function test_tuxcms_cloud_updates_with_no_site_chosen_and_builds_no_site(): void
    {
        config(['tuxcms.cloud' => true]);
        $this->release();
        Process::fake();
        $updater = app(Updater::class);
        $updater->request();
        $this->assertTrue($updater->requested());

        $state = $updater->run(onlyIfRequested: true);

        $this->assertSame('done', $state['status'], $state['message']);
        $this->assertSame("new22222 2026-11-29\n", file_get_contents($this->site.'/RELEASE'));
        $this->assertSame('done', $updater->state()['status']);
        $this->assertFalse($updater->requested());
        Process::assertRan(fn (PendingProcess $process) => $process->command === ['php', '-q', 'artisan', 'migrate', '--force']);
        Process::assertDidntRun(fn (PendingProcess $process) => in_array('site:build', (array) $process->command, true));
    }

    public function test_a_download_that_fails_its_checksum_changes_nothing(): void
    {
        $this->release(sum: str_repeat('0', 64));
        Process::fake();

        $state = app(Updater::class)->run();

        $this->assertSame('failed', $state['status']);
        $this->assertStringContainsString('checksum', $state['message']);
        $this->assertSame("old11111 2026-11-01\n", file_get_contents($this->site.'/RELEASE'));
        $this->assertDirectoryDoesNotExist($this->site.'.next');
        $this->assertDirectoryDoesNotExist($this->site.'.previous');
        Process::assertNothingRan();
    }

    public function test_a_failed_migration_puts_the_old_release_back(): void
    {
        $this->release();
        Process::fake([
            '*migrate*' => Process::result(output: '', errorOutput: 'SQLSTATE: no', exitCode: 1),
            '*' => Process::result(),
        ]);

        $state = app(Updater::class)->run();

        $this->assertSame('failed', $state['status']);
        $this->assertStringContainsString('Rolled back to old11111', $state['message']);
        $this->assertSame("old11111 2026-11-01\n", file_get_contents($this->site.'/RELEASE'));
        $this->assertSame("new22222 2026-11-29\n", file_get_contents($this->site.'.failed/RELEASE'));
    }

    public function test_a_site_on_the_latest_release_is_left_alone(): void
    {
        $this->release('old11111');
        Process::fake();

        $this->assertSame('current', app(Updater::class)->run()['status']);
        Process::assertNothingRan();
    }

    public function test_the_scheduler_carries_out_a_queued_update_without_starting_a_process(): void
    {
        // As on Hostinger, where a job started as a process of its own was
        // marked done without running.
        $this->release('old11111');
        app(Updater::class)->request();
        Process::fake();

        $this->artisan('schedule:run')->assertSuccessful();

        $this->assertFalse(app(Updater::class)->requested());
        $this->assertSame('current', app(Updater::class)->state()['status']);
        Process::assertNothingRan();
    }

    public function test_the_panel_starts_an_update_on_a_site_at_once(): void
    {
        Process::fake();
        config(['tuxcms.fleet.key' => 'tuxfleet_k']);
        $at = time();
        $nonce = 'n'.uniqid();

        $this->call('POST', '/api/v1/fleet/update', [], [], [], [
            'HTTP_X_TUX_TIMESTAMP' => (string) $at,
            'HTTP_X_TUX_NONCE' => $nonce,
            'HTTP_X_TUX_SIGNATURE' => \App\Support\Fleet::sign('tuxfleet_k', 'POST', 'api/v1/fleet/update', '', $at, $nonce),
            'HTTP_ACCEPT' => 'application/json',
        ])->assertStatus(202)->assertJsonPath('data.status', 'queued')->assertJsonPath('data.message', 'Starting now.');

        $this->assertTrue(app(Updater::class)->requested());
        Process::assertRan(fn (PendingProcess $process) => str_contains(implode(' ', (array) $process->command), 'artisan tuxcms:update --queued')
            && str_contains(implode(' ', (array) $process->command), '&'));
    }

    public function test_an_update_that_cannot_start_waits_for_the_daily_run(): void
    {
        Process::fake(['*' => Process::result(exitCode: 1)]);

        $state = app(Updater::class)->start();

        $this->assertSame('queued', $state['status']);
        $this->assertStringContainsString('daily', $state['message']);
        $this->assertTrue(app(Updater::class)->requested());
    }
}
