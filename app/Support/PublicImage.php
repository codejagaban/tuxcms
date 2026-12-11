<?php

namespace App\Support;

use App\Services\Media\ResponsiveImages;

/**
 * A picture as the public API hands it to a site built elsewhere: its full
 * address, its alt text and its smaller copies, so a Next.js or Astro site
 * can write its own srcset without knowing how TuxCMS stores files.
 */
final class PublicImage
{
    /** @return array{url: string, alt: ?string, sizes: list<array{url: string, width: int}>}|null */
    public static function from(?string $url, ?string $alt = null): ?array
    {
        if (blank($url)) {
            return null;
        }

        return [
            'url' => (string) Site::absolute($url),
            'alt' => filled($alt) ? $alt : null,
            'sizes' => app(ResponsiveImages::class)->sizes($url),
        ];
    }
}
