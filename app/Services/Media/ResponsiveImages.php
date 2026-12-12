<?php

namespace App\Services\Media;

use App\Models\Media as SiteMedia;
use App\Support\Site;
use Spatie\Image\Enums\Fit;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Throwable;

/**
 * Smaller copies of every uploaded photo, and the markup that serves them.
 *
 * Each JPEG, PNG or WebP gets WebP copies at a few widths, made as it is
 * uploaded (never larger than the original). When the site is built, every
 * <img> that shows an uploaded photo gets a srcset of those copies, so a
 * phone downloads a small file and a wide screen a sharp one. The original
 * stays as the src, and is what the dashboard and share cards keep using.
 *
 * A theme's own pictures get the same treatment when the theme ships the
 * copies beside them: photo.webp with photo-w480.webp and photo-w960.webp
 * gives a srcset of those two and the original at its own width.
 */
class ResponsiveImages
{
    /** The widths copies are made at, in pixels. */
    public const WIDTHS = [480, 960, 1600, 2400];

    /** Formats GD can read; GIFs are left alone so animations survive. */
    private const MIMES = ['image/jpeg', 'image/png', 'image/webp'];

    private const QUALITY = 80;

    /** @var array<int, ?string> media id => srcset, or null for none */
    private array $srcsets = [];

    /** @var array<string, ?string> theme file path => srcset, or null for none */
    private array $themeSrcsets = [];

    /** The copies, for a model's registerMediaConversions(). */
    public static function register(HasMedia $model, ?Media $media = null): void
    {
        $widths = self::WIDTHS;

        if ($media) {
            $size = in_array($media->mime_type, self::MIMES, true) ? self::size($media) : null;
            if (! $size || ! self::fitsInMemory($size)) {
                return;
            }

            // Copies are never enlarged, so past the original's own width one
            // copy (at that width) is all a wider one would be.
            $smaller = array_values(array_filter($widths, fn (int $width) => $width < $size[0]));
            $next = array_values(array_filter($widths, fn (int $width) => $width >= $size[0]));
            $widths = $next ? [...$smaller, $next[0]] : $smaller;
        }

        foreach ($widths as $width) {
            $model->addMediaConversion(self::conversion($width))
                ->orientation()
                ->fit(Fit::Max, $width, 10000)
                ->format('webp')
                ->quality(self::QUALITY)
                // GD's WebP is already small; the optimiser binaries take
                // seconds a copy for a few percent, inside the upload.
                ->nonOptimized()
                ->nonQueued();
        }
    }

    /**
     * The smaller copies of one photo by its address, narrowest first, as
     * the public API hands them to a site built elsewhere. Empty when the
     * photo has none (a GIF, an SVG, a picture from another site).
     *
     * @return list<array{url: string, width: int}>
     */
    public function sizes(string $url): array
    {
        $srcset = ($prefix = $this->storagePrefix($url, $id))
            ? $this->srcsetFor($id, $prefix)
            : $this->themeSrcset($url);

        if (! $srcset) {
            return [];
        }

        $sizes = [];
        foreach (explode(',', $srcset) as $candidate) {
            if (preg_match('/^\s*(\S+)\s+(\d+)w\s*$/', $candidate, $parts)) {
                $sizes[] = ['url' => (string) Site::absolute($parts[1]), 'width' => (int) $parts[2]];
            }
        }

        return $sizes;
    }

    /** Adds a srcset to each <img> in a built page that shows an uploaded photo. */
    public function apply(string $html): string
    {
        if (! str_contains($html, '/storage/') && ! str_contains($html, '/themes/')) {
            return $html;
        }

        return preg_replace_callback('/<img\b[^>]*>/i', function (array $match) {
            $tag = $match[0];

            if (preg_match('/\ssrcset\s*=/i', $tag)
                || ! preg_match('/\ssrc\s*=\s*(["\'])([^"\']+)\1/i', $tag, $src)) {
                return $tag;
            }

            $srcset = ($prefix = $this->storagePrefix($src[2], $id))
                ? $this->srcsetFor($id, $prefix)
                : $this->themeSrcset(html_entity_decode($src[2], ENT_QUOTES | ENT_HTML5));
            if (! $srcset) {
                return $tag;
            }

            // With no sizes, the browser assumes the full screen width. A
            // lazy image may say "auto" and be sized by its own box instead.
            $sizes = preg_match('/\ssizes\s*=/i', $tag) ? ''
                : (preg_match('/\sloading\s*=\s*["\']?lazy/i', $tag) ? ' sizes="auto, 100vw"' : ' sizes="100vw"');

            return preg_replace('/\s*(\/?>)$/', ' srcset="'.$srcset.'"'.$sizes.'$1', $tag, 1);
        }, $html) ?? $html;
    }

    /**
     * The part of an address before the media folder, when the address is an
     * upload on this site: '/storage/12/a.jpg' gives '/storage/' and id 12.
     */
    private function storagePrefix(string $url, ?int &$id): ?string
    {
        if (! preg_match('~^((?:https?://([^/]+))?/storage/(?:sites/\d+/)?)(\d+)/[^/?#]+$~i', $url, $parts)) {
            return null;
        }

        if ($parts[2] !== '' && ! in_array(strtolower(explode(':', $parts[2])[0]), $this->ownHosts(), true)) {
            return null;
        }

        $id = (int) $parts[3];

        return $parts[1];
    }

    private function srcsetFor(int $id, string $prefix): ?string
    {
        if (! array_key_exists($id, $this->srcsets)) {
            $this->srcsets[$id] = $this->candidates($id);
        }

        return $this->srcsets[$id] === null ? null : str_replace('{prefix}', $prefix, $this->srcsets[$id]);
    }

    /**
     * For a theme picture ("/themes/eto/images/a.webp"): its smaller copies
     * the theme ships beside it, then the original at its own width.
     */
    private function themeSrcset(string $url): ?string
    {
        if (! preg_match('~^(?:https?://([^/]+))?(/themes/[^?#]+?)\.(webp|jpe?g|png)(\?[^#]*)?$~i', $url, $parts)
            || str_contains($parts[2], '..')) {
            return null;
        }

        if ($parts[1] !== '' && ! in_array(strtolower(explode(':', $parts[1])[0]), $this->ownHosts(), true)) {
            return null;
        }

        $key = $parts[2].'.'.$parts[3];
        if (! array_key_exists($key, $this->themeSrcsets)) {
            $this->themeSrcsets[$key] = $this->themeCandidates($parts[2], $parts[3]);
        }

        if ($this->themeSrcsets[$key] === null) {
            return null;
        }

        $prefix = $parts[1] !== '' ? substr($url, 0, strpos($url, $parts[2])) : '';
        $query = $parts[4] ?? '';

        return str_replace(['{prefix}', '{query}'], [htmlspecialchars($prefix, ENT_QUOTES), htmlspecialchars($query, ENT_QUOTES)], $this->themeSrcsets[$key]);
    }

    private function themeCandidates(string $path, string $extension): ?string
    {
        $original = @getimagesize(public_path(ltrim($path, '/').'.'.$extension));
        if (! $original) {
            return null;
        }

        $byWidth = [];
        foreach (self::WIDTHS as $width) {
            $copy = $path.'-'.self::conversion($width).'.webp';
            $size = $width < $original[0] ? @getimagesize(public_path(ltrim($copy, '/'))) : false;
            if ($size && $size[0] < $original[0] && ! isset($byWidth[$size[0]])) {
                $byWidth[$size[0]] = '{prefix}'.htmlspecialchars($copy, ENT_QUOTES).' '.$size[0].'w';
            }
        }

        if (! $byWidth) {
            return null;
        }

        ksort($byWidth);
        $byWidth[$original[0]] = '{prefix}'.htmlspecialchars($path.'.'.$extension, ENT_QUOTES).'{query} '.$original[0].'w';

        return implode(', ', $byWidth);
    }

    /** "{prefix}12/conversions/a-w480.webp 480w, ..." from the copies on disk. */
    private function candidates(int $id): ?string
    {
        $media = SiteMedia::find($id);
        if (! $media) {
            return null;
        }

        $byWidth = [];
        foreach (self::WIDTHS as $width) {
            $name = self::conversion($width);
            try {
                $path = $media->getPath($name);
                $size = is_file($path) ? @getimagesize($path) : false;
            } catch (Throwable) {
                $size = false;
            }

            // A small original gives the same copy for several widths; list it once.
            if ($size && ! isset($byWidth[$size[0]])) {
                $relative = $media->getPathRelativeToRoot($name);
                $byWidth[$size[0]] = '{prefix}'.dirname($relative).'/'.rawurlencode(basename($relative)).' '.$size[0].'w';
            }
        }

        if (! $byWidth) {
            return null;
        }

        ksort($byWidth);

        return implode(', ', $byWidth);
    }

    /** @return list<string> */
    private function ownHosts(): array
    {
        return array_values(array_unique(array_filter(array_map(
            fn ($url) => strtolower((string) parse_url((string) $url, PHP_URL_HOST)),
            [config('app.url'), Site::url()],
        ))));
    }

    private static function conversion(int $width): string
    {
        return 'w'.$width;
    }

    /** [width, height] of the original, or null when it is not a readable image. */
    private static function size(Media $media): ?array
    {
        try {
            $size = @getimagesize($media->getPath());
        } catch (Throwable) {
            return null;
        }

        return $size ? [$size[0], $size[1]] : null;
    }

    /**
     * GD holds the whole photo in memory. A photo too big for the memory PHP
     * may use keeps only its original rather than failing the upload.
     */
    private static function fitsInMemory(array $size): bool
    {
        $needed = (int) ($size[0] * $size[1] * 5 * 1.5) + memory_get_usage();
        $limit = self::bytes((string) ini_get('memory_limit'));
        if ($limit <= 0 || $needed <= $limit) {
            return true;
        }

        @ini_set('memory_limit', (string) ($needed + 64 * 1024 * 1024));

        return self::bytes((string) ini_get('memory_limit')) >= $needed;
    }

    private static function bytes(string $value): int
    {
        $value = trim($value);
        $number = (int) $value;

        return match (strtolower(substr($value, -1))) {
            'g' => $number * 1024 ** 3,
            'm' => $number * 1024 ** 2,
            'k' => $number * 1024,
            default => $number,
        };
    }
}
