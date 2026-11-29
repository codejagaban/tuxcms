<?php

namespace Tests\Feature;

use App\Support\ThemePackages;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class ThemePackagesTest extends TestCase
{
    private string $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->root = sys_get_temp_dir().'/tuxpkg-'.uniqid();
        $this->app->useStoragePath($this->root.'/storage');
        $this->app->setBasePath($this->root.'/app');
        File::ensureDirectoryExists($this->root.'/app');
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->root);
        parent::tearDown();
    }

    private function package(array $files): string
    {
        $dir = $this->root.'/src/acme';
        File::deleteDirectory($dir);
        foreach ($files as $path => $contents) {
            File::ensureDirectoryExists(dirname("{$dir}/{$path}"));
            file_put_contents("{$dir}/{$path}", $contents);
        }

        return $dir;
    }

    public function test_installing_copies_the_parts_keeps_a_copy_and_skips_tooling(): void
    {
        $source = $this->package([
            'resources/views/site/themes/acme/page.blade.php' => 'page',
            'public/themes/acme/site.css' => 'css',
            'public/.well-known/thing.txt' => 'dot',
            'tests/Feature/AcmeTest.php' => 'test',
            'README.md' => 'readme',
            'node_modules/x/index.js' => 'nope',
        ]);

        $this->artisan('theme:install', ['path' => $source])->assertSuccessful();

        $this->assertSame('page', file_get_contents($this->root.'/app/resources/views/site/themes/acme/page.blade.php'));
        $this->assertSame('dot', file_get_contents($this->root.'/app/public/.well-known/thing.txt'));
        $this->assertFileDoesNotExist($this->root.'/app/tests/Feature/AcmeTest.php');
        $this->assertFileDoesNotExist($this->root.'/app/README.md');
        $this->assertSame(['acme'], ThemePackages::installed());
        $this->assertFileExists(ThemePackages::directory().'/acme/public/themes/acme/site.css');
    }

    public function test_a_newer_version_removes_what_it_no_longer_has_and_reapplies_to_a_new_release(): void
    {
        $this->artisan('theme:install', ['path' => $this->package([
            'public/themes/acme/old.css' => 'old',
            'public/themes/acme/site.css' => 'v1',
        ])])->assertSuccessful();
        $this->artisan('theme:install', ['path' => $this->package([
            'public/themes/acme/site.css' => 'v2',
        ])])->assertSuccessful();

        $this->assertFileDoesNotExist($this->root.'/app/public/themes/acme/old.css');
        $this->assertSame('v2', file_get_contents($this->root.'/app/public/themes/acme/site.css'));

        File::ensureDirectoryExists($this->root.'/next');
        $this->assertSame(['acme'], ThemePackages::applyAll($this->root.'/next'));
        $this->assertSame('v2', file_get_contents($this->root.'/next/public/themes/acme/site.css'));
    }

    public function test_a_folder_that_is_not_a_package_is_refused(): void
    {
        $this->artisan('theme:install', ['path' => $this->package(['README.md' => 'x'])])->assertFailed();
        $this->artisan('theme:install', ['path' => $this->root.'/missing'])->assertFailed();
    }
}
