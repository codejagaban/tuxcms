<?php

namespace App\Models\Concerns;

use App\Models\Site;
use App\Support\CurrentSite;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Keeps a model to the current site: every query is filtered to it, and a
 * new row is given it. See App\Support\CurrentSite.
 */
trait BelongsToSite
{
    public static function bootBelongsToSite(): void
    {
        static::addGlobalScope('site', function (Builder $query): void {
            $query->where($query->getModel()->qualifyColumn('site_id'), app(CurrentSite::class)->id());
        });

        static::creating(function (Model $model): void {
            $model->site_id ??= app(CurrentSite::class)->id();
        });
    }

    public function site(): BelongsTo
    {
        return $this->belongsTo(Site::class);
    }
}
