<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\Site;
use App\Support\CurrentSite;
use App\Support\Health;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** Keeping TuxCMS Cloud running: what /up checks, and the nightly backup. */
class CloudRunningTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.cloud' => true]);
    }

    public function test_up_fails_when_the_scheduler_has_stopped(): void
    {
        Cache::forget(Health::HEARTBEAT);
        $this->get('/up')->assertStatus(500);

        Health::beat();
        $this->get('/up')->assertOk();

        $this->travel(10)->minutes();
        $this->get('/up')->assertStatus(500);
    }

    public function test_a_self_hosted_install_only_checks_that_it_boots(): void
    {
        config(['tuxcms.cloud' => false]);
        Cache::forget(Health::HEARTBEAT);

        $this->get('/up')->assertOk();
    }

    public function test_the_backup_holds_every_table_and_its_rows(): void
    {
        app(CurrentSite::class)->run(Site::first(), fn () => Post::create(['title' => "It's a test", 'slug' => 'its-a-test', 'status' => 'draft', 'content' => 'Body']));
        $folder = storage_path('app/backups');
        array_map('unlink', glob($folder.'/tuxcms-*.sql.gz') ?: []);

        $this->artisan('tuxcms:backup')->assertSuccessful();

        $files = glob($folder.'/tuxcms-*.sql.gz');
        $this->assertCount(1, $files);
        $sql = gzdecode(file_get_contents($files[0]));
        $this->assertStringContainsString('CREATE TABLE "posts"', $sql);
        $this->assertStringContainsString("'It''s a test'", $sql);
        $this->assertStringContainsString('CREATE TABLE "sites"', $sql);

        array_map('unlink', $files);
    }

    public function test_old_backups_are_pruned(): void
    {
        $folder = storage_path('app/backups');
        @mkdir($folder, 0700, true);
        array_map('unlink', glob($folder.'/tuxcms-*.sql.gz') ?: []);
        foreach (['2026-01-01-000000', '2026-01-02-000000', '2026-01-03-000000'] as $stamp) {
            touch("{$folder}/tuxcms-{$stamp}.sql.gz");
        }

        $this->artisan('tuxcms:backup', ['--keep' => 2])->assertSuccessful();

        $left = array_map('basename', glob($folder.'/tuxcms-*.sql.gz'));
        $this->assertCount(2, $left);
        // Tonight's and the newest before it.
        $this->assertContains('tuxcms-2026-01-03-000000.sql.gz', $left);
        $this->assertNotContains('tuxcms-2026-01-02-000000.sql.gz', $left);
        array_map('unlink', glob($folder.'/tuxcms-*.sql.gz'));
    }
}
