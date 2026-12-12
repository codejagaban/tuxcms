<?php

namespace App\Support;

use App\Models\Media;
use App\Models\Page;
use App\Models\Post;
use Illuminate\Validation\ValidationException;

/**
 * What one site may use in TuxCMS Cloud: requests, upload space and how many
 * pages and posts it keeps (config tuxcms.limits). A self-hosted install has
 * no limits, so every check here passes there.
 */
class Limits
{
    /** Turns away an upload that would take the site past its space. */
    public static function checkUpload(int $bytes, string $field = 'file'): void
    {
        if (! CurrentSite::cloud()) {
            return;
        }

        $allowed = (int) config('tuxcms.limits.storage_mb') * 1024 * 1024;

        if (self::storageUsed() + $bytes > $allowed) {
            throw ValidationException::withMessages([
                $field => 'This site has used its '.self::megabytes($allowed).' of uploads. Delete files you no longer need to make room.',
            ]);
        }
    }

    /** Turns away a new page or post past the site's limit. */
    public static function checkAnother(string $kind): void
    {
        if (! CurrentSite::cloud()) {
            return;
        }

        $model = ['pages' => Page::class, 'posts' => Post::class][$kind];
        $allowed = (int) config("tuxcms.limits.{$kind}");

        if ($model::query()->count() >= $allowed) {
            throw ValidationException::withMessages([
                'title' => "This site has reached its limit of {$allowed} {$kind}. Delete some to add more.",
            ]);
        }
    }

    /** The bytes the current site's uploads take, its photo copies aside. */
    public static function storageUsed(): int
    {
        return (int) Media::query()->sum('size');
    }

    /** What the current site uses and may use, for the dashboard. */
    public static function usage(): ?array
    {
        if (! CurrentSite::cloud()) {
            return null;
        }

        return [
            'storage' => ['used' => self::storageUsed(), 'limit' => (int) config('tuxcms.limits.storage_mb') * 1024 * 1024],
            'pages' => ['used' => Page::query()->count(), 'limit' => (int) config('tuxcms.limits.pages')],
            'posts' => ['used' => Post::query()->count(), 'limit' => (int) config('tuxcms.limits.posts')],
        ];
    }

    private static function megabytes(int $bytes): string
    {
        $mb = $bytes / 1024 / 1024;

        return $mb >= 1024 ? round($mb / 1024, 1).' GB' : round($mb).' MB';
    }
}
