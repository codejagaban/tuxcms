<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Everything one customer edits. A self-hosted install has one site; TuxCMS
 * Cloud has one per customer. Content models say which site they belong to
 * through App\Models\Concerns\BelongsToSite.
 */
class Site extends Model
{
    protected $fillable = ['name'];
}
