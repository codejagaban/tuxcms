<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The public content endpoints answer only a request that carries one of the
 * site's API keys, sent as "Authorization: Bearer tux_...". Each use is
 * counted on the key.
 */
class RequireApiKey
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = ApiKey::findByPlain($request->bearerToken());

        if (! $key) {
            return response()->json([
                'message' => 'An API key is needed. Copy the public key from the dashboard under Settings, API & webhooks, and send it as "Authorization: Bearer <key>".',
            ], 401);
        }

        $key->recordUse(self::callingSite($request));
        $request->attributes->set('api_key', $key);

        return $next($request);
    }

    /** The host of the site that made the request, when the request names one. */
    private static function callingSite(Request $request): ?string
    {
        foreach (['Origin', 'Referer'] as $header) {
            $host = parse_url((string) $request->headers->get($header), PHP_URL_HOST);
            if (is_string($host) && $host !== '') {
                return mb_substr(strtolower($host), 0, 255);
            }
        }

        return null;
    }
}
