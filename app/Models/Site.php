<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Everything one customer edits. A self-hosted install has one site; TuxCMS
 * Cloud has one per customer. Content models say which site they belong to
 * through App\Models\Concerns\BelongsToSite.
 *
 * A suspended site (TuxCMS Cloud only) answers neither its API nor its
 * dashboard until the suspension is lifted; its content is kept.
 */
class Site extends Model
{
    public const SUSPENDED = 'This site is suspended. Write to support@tuxcms.com to find out why.';

    protected $fillable = ['name'];

    protected function casts(): array
    {
        return ['suspended_at' => 'datetime', 'schema' => 'array'];
    }

    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }

    /** Whether the site with this id is suspended. */
    public static function suspended(int $id): bool
    {
        return static::query()->whereKey($id)->whereNotNull('suspended_at')->exists();
    }
}
