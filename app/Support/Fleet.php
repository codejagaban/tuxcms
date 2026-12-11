<?php

namespace App\Support;

use App\Models\ApiKey;
use App\Models\Enquiry;
use App\Models\Page;
use App\Models\Post;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;

/**
 * The link between a deployment of TuxCMS and the control panel that manages
 * every deployment.
 *
 * Each install holds one fleet key (TUXCMS_FLEET_KEY), and the panel holds a
 * copy. The panel signs every request with it; the install answers only a
 * request whose signature is right, recent and not seen before. Nothing else
 * reaches these endpoints, so an install with no key has none.
 */
class Fleet
{
    /** How far apart the panel's clock and the install's may be, in seconds. */
    public const WINDOW = 300;

    /** How long a one-time sign-in code lasts, in seconds. */
    public const ENTRY_TTL = 60;

    public static function key(): ?string
    {
        $key = config('tuxcms.fleet.key');

        return filled($key) ? $key : null;
    }

    public static function newKey(): string
    {
        return 'tuxfleet_'.rtrim(strtr(base64_encode(random_bytes(36)), '+/', '-_'), '=');
    }

    /** How long a join code from the panel lasts, in seconds. */
    public const JOIN_TTL = 86400;

    /**
     * Writes a key to .env as TUXCMS_FLEET_KEY, replacing any there, and puts
     * it into the running config. Re-caches the config when it was cached, so
     * the web server uses the key straight away. False when .env cannot be
     * written.
     */
    public static function writeKey(string $key): bool
    {
        $env = app()->environmentFilePath();

        if (! is_file($env) || ! is_writable($env)) {
            return false;
        }

        $contents = (string) file_get_contents($env);
        $line = "TUXCMS_FLEET_KEY={$key}";
        $contents = preg_match('/^TUXCMS_FLEET_KEY=.*$/m', $contents)
            ? preg_replace('/^TUXCMS_FLEET_KEY=.*$/m', $line, $contents)
            : rtrim($contents)."\n{$line}\n";
        file_put_contents($env, $contents);
        config(['tuxcms.fleet.key' => $key]);

        if (app()->configurationIsCached()) {
            \Illuminate\Support\Facades\Artisan::call('config:cache');
        }

        return true;
    }

    /**
     * A one-time code the panel hands out, which lets one site add itself to
     * the panel with `php artisan fleet:join`. Lasts a day.
     */
    public static function issueJoinCode(): string
    {
        $code = 'join_'.Str::random(32);
        Cache::put(self::joinKey($code), true, self::JOIN_TTL);

        return $code;
    }

    public static function joinCodeValid(string $code): bool
    {
        return Cache::has(self::joinKey($code));
    }

    public static function spendJoinCode(string $code): void
    {
        Cache::forget(self::joinKey($code));
    }

    private static function joinKey(string $code): string
    {
        return 'fleet:join:'.hash('sha256', $code);
    }

    /**
     * The signature over one request: its time, a random nonce, its method,
     * its path below the site root (such as "api/v1/fleet/status") and a hash
     * of its body. The nonce keeps two identical requests in the same second
     * apart, so neither is taken for a replay of the other.
     */
    public static function sign(string $key, string $method, string $path, string $body, int $timestamp, string $nonce): string
    {
        $payload = implode("\n", [$timestamp, $nonce, strtoupper($method), ltrim($path, '/'), hash('sha256', $body)]);

        return hash_hmac('sha256', $payload, $key);
    }

    /** The headers the panel sends with a signed request. */
    public static function headers(string $key, string $method, string $path, string $body = ''): array
    {
        $timestamp = time();
        $nonce = bin2hex(random_bytes(16));

        return [
            'X-Tux-Timestamp' => (string) $timestamp,
            'X-Tux-Nonce' => $nonce,
            'X-Tux-Signature' => self::sign($key, $method, $path, $body, $timestamp, $nonce),
        ];
    }

    /** Whether a request carries a good signature it has not used before. */
    public static function verify(string $method, string $path, string $body, ?string $timestamp, ?string $nonce, ?string $signature): bool
    {
        $key = self::key();

        if (! $key || ! $timestamp || ! $signature || ! ctype_digit($timestamp) || ! $nonce || strlen($nonce) > 64) {
            return false;
        }

        if (abs(time() - (int) $timestamp) > self::WINDOW) {
            return false;
        }

        if (! hash_equals(self::sign($key, $method, $path, $body, (int) $timestamp, $nonce), $signature)) {
            return false;
        }

        // A nonce works once, so a copied request cannot be sent again.
        return Cache::add('fleet:seen:'.hash('sha256', $nonce), true, self::WINDOW * 2);
    }

    /**
     * Which build of TuxCMS this is. A release made by bin/build-release.sh
     * carries a RELEASE file; a working copy reports its git commit.
     */
    public static function release(): string
    {
        $file = base_path('RELEASE');

        if (is_file($file) && ($release = trim((string) file_get_contents($file))) !== '') {
            return $release;
        }

        if (is_dir(base_path('.git')) && function_exists('shell_exec')) {
            $commit = trim((string) @shell_exec('git -C '.escapeshellarg(base_path()).' rev-parse --short HEAD 2>/dev/null'));

            if ($commit !== '') {
                return $commit.' (working copy)';
            }
        }

        return 'unknown';
    }

    /** What the panel shows about this install. */
    public static function status(): array
    {
        $owner = Access::ownerEmail();

        return [
            'name' => Site::name(),
            'url' => Site::url(),
            'release' => self::release(),
            'php' => PHP_VERSION,
            'laravel' => app()->version(),
            'theme' => config('site.theme') ?: null,
            'last_published_at' => PublishState::lastPublishedAt()?->toAtomString(),
            'unpublished_changes' => PublishState::hasPendingChanges(),
            'pages' => Page::count(),
            'posts' => Post::count(),
            'people' => User::count(),
            'enquiries_this_month' => Enquiry::where('created_at', '>=', now()->subDays(30))->count(),
            // Which outside sites read content here, and how much. Never the keys.
            'api_keys' => ApiKey::latest('last_used_at')->get()->map(fn (ApiKey $key) => [
                'name' => $key->name,
                'kind' => $key->kind,
                'requests' => $key->requests,
                'last_used_at' => $key->last_used_at?->toAtomString(),
                'last_origin' => $key->last_origin,
            ])->all(),
            'owner' => $owner,
            'owner_signed_up' => $owner !== null && User::whereRaw('lower(email) = ?', [$owner])->exists(),
            // The last update, or the one waiting for the site's cron.
            'update' => app(\App\Services\Fleet\Updater::class)->state(),
            'checked_at' => now()->toAtomString(),
        ];
    }

    /**
     * A one-time code that signs the overall admin in to this install's
     * dashboard. The account is made here first if it does not exist yet.
     *
     * @return array{code: string, url: string, created: bool}|null
     */
    public static function entry(): ?array
    {
        $email = Access::ownerEmail();

        if (! $email) {
            return null;
        }

        $owner = User::whereRaw('lower(email) = ?', [$email])->first();
        $created = $owner === null;

        if ($created) {
            $owner = User::create([
                'name' => 'Overall admin',
                'email' => $email,
                // Nobody knows this password: the overall admin comes in from
                // the panel, or resets it.
                'password' => Str::password(48),
            ]);
        }

        if (! $owner->hasRole('admin')) {
            $owner->syncRoles(['admin']);
        }

        $code = Str::random(48);
        Cache::put(self::entryKey($code), $owner->id, self::ENTRY_TTL);

        return [
            'code' => $code,
            // In the fragment, so the code never reaches a server log.
            'url' => rtrim(config('app.url'), '/').'/admin/enter#code='.$code,
            'created' => $created,
        ];
    }

    /** Spends a sign-in code, giving the account it was made for. */
    public static function redeem(string $code): ?User
    {
        $id = Cache::pull(self::entryKey($code));

        return $id ? User::find($id) : null;
    }

    private static function entryKey(string $code): string
    {
        return 'fleet:entry:'.hash('sha256', $code);
    }
}
