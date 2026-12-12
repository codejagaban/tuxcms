<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * One address on the site's waitlist. While `spam_reason` is set the spam
 * filter is holding it, and it is not on the list or in the export.
 */
class WaitlistSignup extends Model
{
    use BelongsToSite;

    protected $fillable = ['email', 'name', 'source', 'spam_reason'];

    public function scopeHeld(Builder $query): void
    {
        $query->whereNotNull('spam_reason');
    }

    public function scopeJoined(Builder $query): void
    {
        $query->whereNull('spam_reason');
    }
}
