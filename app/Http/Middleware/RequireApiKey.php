<?php

namespace App\Http\Middleware;

use App\Models\ApiKey;
use App\Models\Site;
use App\Support\CurrentSite;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * The public content endpoints answer only a request that carries one of the
 * site's API keys, sent as "Authorization: Bearer tux_...". Each use is
 * counted on the key. `api.key:preview` takes only the preview key, which
 * reads drafts.
 *
 * The key also says which site is asking: its content is the content served.
 * `api.key:open` is for the forms and page reads that work without a key on
 * a self-hosted install; in TuxCMS Cloud they need one too, to know the site.
 */
class RequireApiKey
{
    public const OPEN = 'open';

    public const SITE_HEADER = 'X-TuxCMS-Site';

    public function handle(Request $request, Closure $next, ?string $kind = null): Response
    {
        $key = ApiKey::findByPlain($request->bearerToken());

        if (! $key && $kind === self::OPEN && ! CurrentSite::cloud()) {
            return $next($request);
        }

        // The dashboard reads pages through these routes too, signed in and
        // without a key: in the cloud it reads the site its person chose.
        if (! $key && $kind === self::OPEN && ($user = Auth::guard('sanctum')->user())) {
            $request->setUserResolver(fn () => $user);

            return app(ChooseSite::class)->handle($request, $next);
        }

        if (! $key) {
            return response()->json([
                'message' => $kind === ApiKey::PREVIEW
                    ? 'The preview key is needed. Make one in the dashboard under API & webhooks, and send it as "Authorization: Bearer <key>".'
                    : 'An API key is needed. Copy the public key from the dashboard under API & webhooks, and send it as "Authorization: Bearer <key>".',
            ], 401);
        }

        if ($kind === ApiKey::PREVIEW && ! $key->isPreview()) {
            return response()->json([
                'message' => 'Drafts need the preview key, not the public key. Make one in the dashboard under API & webhooks, and keep it on your server.',
            ], 403);
        }

        if (CurrentSite::cloud() && Site::suspended($key->site_id)) {
            return response()->json(['message' => Site::SUSPENDED], 403);
        }

        app(CurrentSite::class)->set($key->site_id);
        $key->recordUse(self::callingSite($request));
        $request->attributes->set('api_key', $key);

        $response = $next($request);

        // Tells the Cloudflare Worker in front of the cloud API whose answer
        // this is, so it can keep it under that site's cache version.
        if (CurrentSite::cloud()) {
            $response->headers->set(self::SITE_HEADER, (string) $key->site_id);
        }

        return $response;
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
