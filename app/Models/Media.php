<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Spatie\MediaLibrary\MediaCollections\Models\Media as SpatieMedia;

/** An upload, kept to its site. Used by spatie/laravel-medialibrary through config/media-library.php. */
class Media extends SpatieMedia
{
    use BelongsToSite;
}
