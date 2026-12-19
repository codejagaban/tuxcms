<?php

namespace App\Services\Fleet;

use App\Models\Setting;
use App\Support\ChildProcess;
use App\Support\CurrentSite;
use App\Support\Fleet;
use App\Support\ThemePackages;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Throwable;
use ZipArchive;

/**
 * Updates this site to the latest TuxCMS release, on the server itself.
 *
 * The control panel asks for an update and the site starts it at once in a
 * background process (`start()`), so the work runs outside any web request
 * and its time limit. If that cannot start, the site's daily cron runs
 * `tuxcms:update --queued` and carries it out then. Either way:
 *
 *   1. find the latest release (bin/publish-release.sh) on GitHub;
 *   2. download it and check its SHA-256;
 *   3. unpack it beside this app as <app>.next;
 *   4. carry over .env and storage/app (uploads, theme packages), and put
 *      every installed theme package back in;
 *   5. check the new code boots, then swap: <app> becomes <app>.previous and
 *      <app>.next becomes <app>, so the web root's path never changes;
 *   6. in the new code, migrate, cache and rebuild the site;
 *   7. once all of that has passed, delete <app>.previous, so old copies do
 *      not pile up on hosting that limits how many files an account holds.
 *
 * If a step after the swap fails, the old code is swapped back. A migration
 * that already ran cannot be undone automatically; the state says so.
 */
class Updater
{
    public const REQUEST = 'update_request';

    public const STATE = 'update_state';

    /** The latest published release, looked up at most every ten minutes. */
    public function latest(bool $fresh = false): ?array
    {
        $repository = config('tuxcms.releases.repository');
        $key = 'tuxcms:latest-release:'.$repository;

        if ($fresh) {
            Cache::forget($key);
        }

        return Cache::remember($key, 600, function () use ($repository) {
            try {
                $response = Http::acceptJson()->timeout(10)
                    ->get("https://api.github.com/repos/{$repository}/releases/latest");
            } catch (Throwable) {
                return null;
            }

            if ($response->failed()) {
                return null;
            }

            $assets = collect($response->json('assets', []));
            // The commit-named zip; tuxcms.zip is the same file under a fixed name.
            $zip = $assets->first(fn ($asset) => preg_match('/^tuxcms-.+\.zip$/', $asset['name'] ?? ''))
                ?? $assets->first(fn ($asset) => str_ends_with($asset['name'] ?? '', '.zip'));
            $sum = $zip ? $assets->firstWhere('name', $zip['name'].'.sha256') : null;
            $tag = (string) $response->json('tag_name');

            if (! $zip || ! $sum || ! str_starts_with($tag, 'release-')) {
                return null;
            }

            return [
                'tag' => $tag,
                'commit' => substr($tag, strlen('release-')),
                'zip' => $zip['browser_download_url'],
                'sha256' => $sum['browser_download_url'],
                'published_at' => $response->json('published_at'),
            ];
        });
    }

    /** The commit this site runs, from its RELEASE file. */
    public function current(): string
    {
        return strtok(Fleet::release(), ' ') ?: 'unknown';
    }

    /** Asks for an update; the next `tuxcms:update --queued` carries it out. */
    public function request(): void
    {
        $this->write(self::REQUEST, now()->toAtomString());
        $this->record('queued', 'Waiting for the site\'s daily scheduled run.');
    }

    /**
     * Asks for an update and starts it straight away in a process of its own,
     * which outlives the web request that started it. Returns the state.
     */
    public function start(): array
    {
        $this->request();

        if ($this->launch()) {
            return $this->record('queued', 'Starting now.');
        }

        return $this->state();
    }

    /**
     * Runs `tuxcms:update --queued` in the background, detached (setsid where
     * there is one) and with no pipes back to this process, so the web
     * request returns at once and the update carries on after it.
     */
    private function launch(): bool
    {
        $update = 'cd '.escapeshellarg(base_path()).' && exec '.escapeshellarg($this->php())
            .' -q artisan tuxcms:update --queued >> '.escapeshellarg(storage_path('logs/update.log')).' 2>&1';
        $detached = 'if command -v setsid >/dev/null 2>&1; then setsid /bin/sh -c '.escapeshellarg($update)
            .'; else nohup /bin/sh -c '.escapeshellarg($update).'; fi';

        try {
            return ChildProcess::startDetached($detached);
        } catch (Throwable) {
            return false;
        }
    }

    public function requested(): bool
    {
        return filled($this->read(self::REQUEST));
    }

    /** @return array{status: string, message: string, at: string, from?: string, to?: string}|null */
    public function state(): ?array
    {
        $state = json_decode((string) $this->read(self::STATE), true);

        return is_array($state) ? $state : null;
    }

    /**
     * Carries out an update now. With $onlyIfRequested, does nothing unless
     * one was asked for. Returns the state it finished in.
     */
    public function run(bool $onlyIfRequested = false): ?array
    {
        if ($onlyIfRequested && ! $this->requested()) {
            return null;
        }

        $lock = Cache::lock('tuxcms:update', 1800);
        if (! $lock->get()) {
            return $this->state();
        }

        try {
            $this->write(self::REQUEST, '');

            return $this->update();
        } finally {
            $lock->release();
        }
    }

    private function update(): array
    {
        $from = $this->current();
        $latest = $this->latest(fresh: true);

        if (! $latest) {
            return $this->record('failed', 'Could not find the latest release on GitHub.', $from);
        }
        if ($latest['commit'] === $from) {
            return $this->record('current', "Already on the latest release, {$from}.", $from, $from);
        }

        $base = base_path();
        $next = $base.'.next';
        $previous = $base.'.previous';
        $work = storage_path('app/updates');
        $zip = "{$work}/{$latest['tag']}.zip";

        try {
            $this->record('running', "Downloading {$latest['commit']}.", $from, $latest['commit']);
            File::ensureDirectoryExists($work);
            Http::timeout(600)->sink($zip)->throw()->get($latest['zip']);
            $expected = strtolower(trim(strtok((string) Http::timeout(30)->throw()->get($latest['sha256'])->body(), " \n")));
            if (! hash_equals($expected, hash_file('sha256', $zip))) {
                throw new RuntimeException('The download did not match its checksum, so it was not used.');
            }

            $this->record('running', 'Unpacking.', $from, $latest['commit']);
            File::deleteDirectory($next);
            $this->unpack($zip, $next);
            File::deleteDirectory($work);

            copy("{$base}/.env", "{$next}/.env");
            @chmod("{$next}/.env", 0600);
            File::deleteDirectory("{$next}/storage/app");
            File::copyDirectory(storage_path('app'), "{$next}/storage/app");
            ThemePackages::applyAll($next);

            $this->artisan($next, ['--version']);
        } catch (Throwable $e) {
            File::deleteDirectory($next);
            File::deleteDirectory($work);

            return $this->record('failed', 'Nothing changed: '.$e->getMessage(), $from, $latest['commit']);
        }

        // The swap. From here this process runs code that has moved, so it
        // only uses what it has already loaded: rename, ChildProcess and Setting.
        $cloud = CurrentSite::cloud();
        File::deleteDirectory($previous);
        rename($base, $previous);
        rename($next, $base);

        try {
            @unlink("{$base}/public/storage");
            $this->artisan($base, ['optimize:clear']);
            $this->linkStorage($base);
            $commands = [['migrate', '--force'], ['config:cache'], ['route:cache'], ['view:cache']];
            // TuxCMS Cloud builds no sites: each is built elsewhere, from the API.
            if (! $cloud) {
                $commands[] = ['site:build', '--quiet-progress'];
            }
            foreach ($commands as $command) {
                $this->artisan($base, $command);
            }
        } catch (Throwable $e) {
            File::deleteDirectory($base.'.failed');
            rename($base, $base.'.failed');
            rename($previous, $base);
            $this->artisan($base, ['optimize:clear'], strict: false);

            return $this->record('failed', 'Rolled back to '.$from.': '.$e->getMessage().' Any migration that had already run was kept.', $from, $latest['commit']);
        }

        // The new release passed every step, so the old code is no longer
        // needed to roll back.
        File::deleteDirectory($previous);

        return $this->record('done', "Updated from {$from} to {$latest['commit']}.", $from, $latest['commit']);
    }

    private function unpack(string $zip, string $destination): void
    {
        $archive = new ZipArchive;
        if ($archive->open($zip) !== true) {
            throw new RuntimeException('The download is not a readable zip.');
        }

        $unpack = $destination.'.unpack';
        File::deleteDirectory($unpack);
        $archive->extractTo($unpack);
        $archive->close();

        // The release holds one folder (tuxcms/) with the app inside.
        $inner = glob($unpack.'/*', GLOB_ONLYDIR) ?: [];
        if (count($inner) !== 1 || ! is_file($inner[0].'/artisan')) {
            File::deleteDirectory($unpack);
            throw new RuntimeException('The download does not hold a TuxCMS app.');
        }

        rename($inner[0], $destination);
        File::deleteDirectory($unpack);
    }

    private function artisan(string $app, array $arguments, bool $strict = true): void
    {
        [$code, $output] = ChildProcess::run([$this->php(), '-q', 'artisan', ...$arguments], $app);

        if ($strict && $code !== 0) {
            throw new RuntimeException('artisan '.implode(' ', $arguments).' failed'.($output ? ': '.mb_substr($output, -300) : '.'));
        }
    }

    /**
     * public/storage, the link to the uploads. Hosts that switch off PHP's
     * symlink() (Hostinger) fail storage:link, so the shell's ln makes it.
     */
    private function linkStorage(string $app): void
    {
        $this->artisan($app, ['storage:link'], strict: false);

        if (! is_link("{$app}/public/storage")) {
            [$code, $output] = ChildProcess::run(['ln', '-s', '../storage/app/public', 'public/storage'], $app);
            if ($code !== 0) {
                throw new RuntimeException('Could not link public/storage'.($output ? ': '.mb_substr($output, -300) : '.'));
            }
        }
    }

    private function php(): string
    {
        return \App\Support\Php::binary();
    }

    private function record(string $status, string $message, ?string $from = null, ?string $to = null): array
    {
        $state = array_filter(['status' => $status, 'message' => $message, 'from' => $from, 'to' => $to, 'at' => now()->toAtomString()]);
        $this->write(self::STATE, json_encode($state));

        return $state;
    }

    /**
     * Where the request and the state are kept. A site of its own keeps them
     * with its settings. TuxCMS Cloud is one install of many sites, with none
     * chosen while it updates, so there they are kept for the install.
     */
    private function read(string $key): ?string
    {
        if (CurrentSite::cloud()) {
            return Cache::get('tuxcms:'.$key);
        }

        return Setting::getString($key);
    }

    private function write(string $key, string $value): void
    {
        if (CurrentSite::cloud()) {
            Cache::forever('tuxcms:'.$key, $value);

            return;
        }

        Setting::set($key, $value, 'system');
    }
}
