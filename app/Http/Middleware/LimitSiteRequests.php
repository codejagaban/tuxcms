<?php

namespace App\Http\Middleware;

use App\Support\CurrentSite;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Symfony\Component\HttpFoundation\Response;

/**
 * In TuxCMS Cloud, a site's API traffic shares one allowance a minute
 * (config tuxcms.limits.requests_per_minute), however many visitors or
 * servers it comes from, so one busy site cannot slow the others. It runs
 * after the API key has chosen the site. A self-hosted install is not limited
 * here; its per-address throttles still apply.
 */
class LimitSiteRequests
{
    public function handle(Request $request, Closure $next): Response
    {
        $site = app(CurrentSite::class);

        if (! CurrentSite::cloud() || ! $site->has()) {
            return $next($request);
        }

        $key = 'site-requests:'.$site->id();
        $allowed = (int) config('tuxcms.limits.requests_per_minute');

        if (RateLimiter::tooManyAttempts($key, $allowed)) {
            return response()->json([
                'message' => 'This site has made too many requests this minute. Cache answers for a minute, or try again shortly.',
            ], 429, ['Retry-After' => RateLimiter::availableIn($key)]);
        }

        RateLimiter::hit($key, 60);

        $response = $next($request);
        $response->headers->set('X-Site-RateLimit-Limit', (string) $allowed);
        $response->headers->set('X-Site-RateLimit-Remaining', (string) max(0, RateLimiter::remaining($key, $allowed)));

        return $response;
    }
}
