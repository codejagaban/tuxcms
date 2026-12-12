<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use App\Services\Media\ResponsiveImages;
use Illuminate\Database\Eloquent\Model;
use Spatie\MediaLibrary\HasMedia;
use Spatie\MediaLibrary\InteractsWithMedia;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * Owns media uploaded to the site library — images that aren't attached to a
 * particular page (logos, share images, downloads reused across the site).
 *
 * One row per site.
 */
class MediaLibrary extends Model implements HasMedia
{
    use BelongsToSite, InteractsWithMedia;

    protected $table = 'media_libraries';

    protected $guarded = [];

    public static function singleton(): self
    {
        return static::firstOrCreate([]);
    }

    public function registerMediaCollections(): void
    {
        $this->addMediaCollection('library');
    }

    /** Smaller WebP copies of each photo; see ResponsiveImages. */
    public function registerMediaConversions(?Media $media = null): void
    {
        ResponsiveImages::register($this, $media);
    }
}
