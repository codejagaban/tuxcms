<?php

namespace App\Support;

/**
 * The short-lived ticket that "Preview on site" hands a site built elsewhere.
 *
 * The other site's /api/draft route must not switch on draft mode for anyone
 * who finds the address, so the link carries a token naming the path and when
 * it runs out and the site it is for, signed with the app key. The site checks it with TuxCMS, using
 * its preview key, before it shows a draft.
 */
class PreviewLink
{
    /** How long a link works, in seconds. */
    public const LIFETIME = 3600;

    public static function token(string $path, ?int $expires = null): string
    {
        $payload = self::encode(json_encode(['p' => $path, 'e' => $expires ?? time() + self::LIFETIME, 's' => app(CurrentSite::class)->id()]));

        return $payload.'.'.self::sign($payload);
    }

    /** The path a token was made for, or null when it is forged or expired. */
    public static function verify(?string $token): ?string
    {
        if (! is_string($token) || substr_count($token, '.') !== 1) {
            return null;
        }

        [$payload, $signature] = explode('.', $token);
        if (! hash_equals(self::sign($payload), $signature)) {
            return null;
        }

        $data = json_decode(self::decode($payload), true);
        if (! is_array($data) || ! is_string($data['p'] ?? null) || ! is_int($data['e'] ?? null) || $data['e'] < time()) {
            return null;
        }

        // A link opens drafts only on the site it was made on. Links from before
        // sites name none; they run out within the hour, and never count in the cloud.
        $site = $data['s'] ?? null;
        if ($site === null ? CurrentSite::cloud() : $site !== app(CurrentSite::class)->id()) {
            return null;
        }

        return $data['p'];
    }

    /** The address on the other site that switches on draft mode for a path. */
    public static function url(string $site, string $path): string
    {
        return rtrim($site, '/').'/api/draft?'.http_build_query(['path' => $path, 'token' => self::token($path)]);
    }

    private static function sign(string $payload): string
    {
        return self::encode(hash_hmac('sha256', 'preview-link|'.$payload, (string) config('app.key'), true));
    }

    private static function encode(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }

    private static function decode(string $text): string
    {
        return (string) base64_decode(strtr($text, '-_', '+/'));
    }
}
