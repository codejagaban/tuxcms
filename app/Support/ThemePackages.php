<?php

namespace App\Support;

use Illuminate\Support\Facades\File;
use InvalidArgumentException;
use Symfony\Component\Finder\Finder;

/**
 * A client's theme kept apart from TuxCMS: a folder (usually its own git
 * repository, like horeb-theme) whose app/, resources/, public/ and database/
 * hold the theme's files at the paths they take inside TuxCMS.
 *
 * Installing one keeps a copy under storage/app/theme-packages/<name>, then
 * copies its files into the app. storage/app moves to every new release, so
 * `tuxcms:update` puts every installed theme back into the new code before it
 * goes live: TuxCMS itself stays the same on every site.
 *
 * Each package remembers the files it wrote, so installing a newer version
 * also removes the files that version no longer has.
 */
class ThemePackages
{
    /** The parts of a package copied into the app. */
    public const PARTS = ['app', 'resources', 'public', 'database'];

    /** Never copied: a package's own tooling and tests. */
    private const SKIP = ['.git', 'node_modules', 'vendor', 'tests'];

    public static function directory(): string
    {
        return storage_path('app/theme-packages');
    }

    /** @return array<int, string> */
    public static function installed(): array
    {
        $dirs = glob(self::directory().'/*', GLOB_ONLYDIR) ?: [];

        return array_values(array_map('basename', $dirs));
    }

    /** Keeps a copy of the package and applies it to this app. Returns its name. */
    public static function install(string $source, ?string $name = null): string
    {
        $source = rtrim($source, '/');
        $name = $name ?: basename($source);

        if (! is_dir($source)) {
            throw new InvalidArgumentException("{$source} is not a folder.");
        }
        if (! preg_match('/^[a-z0-9][a-z0-9_-]*$/', $name)) {
            throw new InvalidArgumentException("\"{$name}\" is not a usable package name: lower-case letters, digits, - and _ only.");
        }
        if (! collect(self::PARTS)->contains(fn ($part) => is_dir("{$source}/{$part}"))) {
            throw new InvalidArgumentException("{$source} has none of ".implode(', ', self::PARTS).'/, so it is not a theme package.');
        }

        $kept = self::directory()."/{$name}";
        if (realpath($source) !== realpath($kept)) {
            File::deleteDirectory($kept);
            File::ensureDirectoryExists($kept);
            foreach (self::PARTS as $part) {
                if (is_dir("{$source}/{$part}")) {
                    self::copyTree("{$source}/{$part}", "{$kept}/{$part}");
                }
            }
        }

        self::apply($name, base_path());

        return $name;
    }

    /** Copies every installed package into the app at $target (a new release, say). */
    public static function applyAll(string $target): array
    {
        $names = self::installed();
        foreach ($names as $name) {
            self::apply($name, $target);
        }

        return $names;
    }

    /**
     * Copies one kept package's files into the app at $target, and removes
     * any file an earlier version wrote there that this version no longer has.
     */
    public static function apply(string $name, string $target): void
    {
        $kept = self::directory()."/{$name}";
        $manifest = self::directory()."/{$name}.files.json";
        $before = is_file($manifest) ? (array) json_decode((string) file_get_contents($manifest), true) : [];
        $written = [];

        foreach (self::PARTS as $part) {
            if (! is_dir("{$kept}/{$part}")) {
                continue;
            }
            foreach (Finder::create()->files()->ignoreDotFiles(false)->in("{$kept}/{$part}") as $file) {
                $relative = $part.'/'.str_replace('\\', '/', $file->getRelativePathname());
                $destination = "{$target}/{$relative}";
                File::ensureDirectoryExists(dirname($destination), 0755);
                copy($file->getPathname(), $destination);
                @chmod($destination, 0644);
                $written[] = $relative;
            }
        }

        // Only within this target: a manifest from another release still
        // names the same relative paths, so stale files are found either way.
        foreach (array_diff($before, $written) as $stale) {
            if (is_file("{$target}/{$stale}")) {
                @unlink("{$target}/{$stale}");
            }
        }

        file_put_contents($manifest, json_encode(array_values($written), JSON_PRETTY_PRINT));
    }

    private static function copyTree(string $from, string $to): void
    {
        File::ensureDirectoryExists($to, 0755);
        $finder = Finder::create()->files()->ignoreDotFiles(false)->in($from)
            ->exclude(self::SKIP)->notPath('#(^|/)(\.git|node_modules|vendor|tests)/#');

        foreach ($finder as $file) {
            $destination = $to.'/'.$file->getRelativePathname();
            File::ensureDirectoryExists(dirname($destination), 0755);
            copy($file->getPathname(), $destination);
        }
    }
}
