<?php

namespace App\Support;

use App\Models\Page;
use App\Models\Setting;
use Illuminate\Support\Carbon;

class PublishState
{
    private const CHANGED_KEY = 'content_changed_at';

    private const PUBLISHED_KEY = 'last_published_at';

    /**
     * What a change touched, so a site built elsewhere can rebuild only that.
     * "site" is everything else (settings, media), which every page may show.
     */
    public const AREAS = ['pages', 'posts', 'jobs', 'site'];

    public static function markChanged(string $area = 'site'): void
    {
        $now = now()->toAtomString();
        Setting::set(self::CHANGED_KEY, $now, 'system');
        Setting::set(self::CHANGED_KEY.':'.$area, $now, 'system');
        EdgeCache::forget();
    }

    /**
     * The areas changed since the last publish, in AREAS order. Before the
     * first publish, all of them.
     *
     * @return array<int, string>
     */
    public static function changedAreas(): array
    {
        $published = self::lastPublishedAt();

        return array_values(array_filter(self::AREAS, function (string $area) use ($published) {
            if (! $published) {
                return true;
            }
            $changed = Setting::getString(self::CHANGED_KEY.':'.$area);

            return $changed && Carbon::parse($changed)->greaterThan($published);
        }));
    }

    public static function markPublished(Carbon $builtFrom): void
    {
        Setting::set(self::PUBLISHED_KEY, $builtFrom->toAtomString(), 'system');
    }

    public static function lastPublishedAt(): ?Carbon
    {
        $value = Setting::getString(self::PUBLISHED_KEY);

        return $value ? Carbon::parse($value) : null;
    }

    public static function hasPendingChanges(): bool
    {
        $changed = Setting::getString(self::CHANGED_KEY);
        $published = self::lastPublishedAt();

        return ! $published || ($changed && Carbon::parse($changed)->greaterThan($published));
    }

    public static function pendingCount(): int
    {
        if (! self::lastPublishedAt()) {
            return max(Page::withTrashed()->count(), self::hasPendingChanges() ? 1 : 0);
        }

        return self::hasPendingChanges() ? 1 : 0;
    }
}
