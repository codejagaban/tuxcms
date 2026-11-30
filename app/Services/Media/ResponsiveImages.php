<?php

namespace App\Services\Media;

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

    /** Adds a srcset to each <img> in a built page that shows an uploaded photo. */
    public function apply(string $html): string
    {
        if (! str_contains($html, '/storage/')) {
            return $html;
        }

        return preg_replace_callback('/<img\b[^>]*>/i', function (array $match) {
            $tag = $match[0];

            if (preg_match('/\ssrcset\s*=/i', $tag)
                || ! preg_match('/\ssrc\s*=\s*(["\'])([^"\']+)\1/i', $tag, $src)
                || ! ($prefix = $this->storagePrefix($src[2], $id))
                || ! ($srcset = $this->srcsetFor($id, $prefix))) {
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
        if (! preg_match('~^((?:https?://([^/]+))?/storage/)(\d+)/[^/?#]+$~i', $url, $parts)) {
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

    /** "{prefix}12/conversions/a-w480.webp 480w, ..." from the copies on disk. */
    private function candidates(int $id): ?string
    {
        $media = Media::find($id);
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
