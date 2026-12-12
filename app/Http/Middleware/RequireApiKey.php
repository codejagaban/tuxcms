<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The public content endpoints answer only a request that carries one of the
 * site's API keys, sent as "Authorization: Bearer tux_...". Each use is
 * counted on the key. `api.key:preview` takes only the preview key, which
 * reads drafts.
 */
class RequireApiKey
{
    public function handle(Request $request, Closure $next, ?string $kind = null): Response
    {
        $key = ApiKey::findByPlain($request->bearerToken());

        if (! $key) {
            return response()->json([
                'message' => $kind === ApiKey::PREVIEW
                    ? 'The preview key is needed. Make one in the dashboard under Settings, API & webhooks, and send it as "Authorization: Bearer <key>".'
                    : 'An API key is needed. Copy the public key from the dashboard under Settings, API & webhooks, and send it as "Authorization: Bearer <key>".',
            ], 401);
        }

        if ($kind === ApiKey::PREVIEW && ! $key->isPreview()) {
            return response()->json([
                'message' => 'Drafts need the preview key, not the public key. Make one in the dashboard under Settings, API & webhooks, and keep it on your server.',
            ], 403);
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
