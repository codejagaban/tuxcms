<?php

namespace App\Support;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

use function Illuminate\Support\defer;

/**
 * TuxCMS Cloud: tells the Cloudflare Worker in front of the API that a site
 * changed. The Worker keeps each site's public answers under the site's cache
 * version, read from Cloudflare KV; writing a new version here retires them
 * all at once. The write happens after the response, once per site however
 * many changes one request made, and a failure never fails the change: the
 * Worker's kept answers expire on their own anyway.
 */
class EdgeCache
{
    public const KEY_PREFIX = 'site:';

    public static function enabled(): bool
    {
        return CurrentSite::cloud()
            && filled(config('tuxcms.edge.account'))
            && filled(config('tuxcms.edge.namespace'))
            && filled(config('tuxcms.edge.token'));
    }

    /** Retires the kept answers of the current site, or of the one given. */
    public static function forget(?int $siteId = null): void
    {
        if (! self::enabled()) {
            return;
        }

        $current = app(CurrentSite::class);
        $siteId ??= $current->has() ? $current->id() : null;

        if (! $siteId) {
            return;
        }

        // Named, so many changes in one request still make one write.
        defer(fn () => self::write($siteId), 'edge-cache:'.$siteId);
    }

    private static function write(int $siteId): void
    {
        $url = sprintf(
            'https://api.cloudflare.com/client/v4/accounts/%s/storage/kv/namespaces/%s/values/%s',
            config('tuxcms.edge.account'),
            config('tuxcms.edge.namespace'),
            self::KEY_PREFIX.$siteId,
        );

        try {
            $response = Http::withToken(config('tuxcms.edge.token'))
                ->timeout(5)
                ->withBody(self::version(), 'text/plain')
                ->put($url);

            if (! $response->successful()) {
                Log::warning('The edge cache version was not written.', ['site' => $siteId, 'status' => $response->status()]);
            }
        } catch (Throwable $error) {
            Log::warning('The edge cache version was not written.', ['site' => $siteId, 'error' => $error->getMessage()]);
        }
    }

    /** A new version each time: the time in microseconds. */
    private static function version(): string
    {
        return (string) (int) (microtime(true) * 1_000_000);
    }
}
