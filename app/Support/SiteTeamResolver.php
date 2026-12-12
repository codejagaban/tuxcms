<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Model;
use Spatie\Permission\Contracts\PermissionsTeamResolver;
use Throwable;

/**
 * Roles are given per site: spatie/laravel-permission's "team" is the
 * current site, so a person can be an admin on one site and an author on
 * another. With no site chosen (in the cloud, or before the sites table
 * exists) only roles given on no site count.
 */
class SiteTeamResolver implements PermissionsTeamResolver
{
    public function getPermissionsTeamId(): int|string|null
    {
        try {
            return app(CurrentSite::class)->id();
        } catch (Throwable) {
            return null;
        }
    }

    public function setPermissionsTeamId(int|string|Model|null $id): void
    {
        $id === null ? app(CurrentSite::class)->forget() : app(CurrentSite::class)->set($id instanceof Model ? $id->getKey() : (int) $id);
    }
}
