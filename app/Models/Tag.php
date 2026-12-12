<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Spatie\Tags\Tag as SpatieTag;

/** A post tag, kept to its site. Used by spatie/laravel-tags through config/tags.php. */
class Tag extends SpatieTag
{
    use BelongsToSite;
}
