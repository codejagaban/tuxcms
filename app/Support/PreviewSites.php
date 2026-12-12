<?php

namespace App\Support;

use App\Models\Setting;

/**
 * The addresses of the sites built elsewhere that drafts can be previewed on,
 * such as the live site and a staging copy. Kept one per line in the
 * preview_site_url setting, so a site saved when there could be only one
 * still reads as a list of one.
 */
class PreviewSites
{
    public const KEY = 'preview_site_url';

    public const MAX = 10;

    /** @return array<int, string> */
    public static function all(): array
    {
        $lines = preg_split('/\R/', (string) Setting::getString(self::KEY)) ?: [];

        return array_values(array_unique(array_filter(array_map(
            fn (string $line) => rtrim(trim($line), '/'),
            $lines,
        ))));
    }

    /** @param  array<int, string>  $sites */
    public static function save(array $sites): array
    {
        $clean = array_values(array_unique(array_filter(array_map(
            fn ($site) => rtrim(trim((string) $site), '/'),
            $sites,
        ))));

        Setting::set(self::KEY, implode("\n", $clean), 'general');

        return $clean;
    }

    /** The given address if it is one of the sites, else the first site. */
    public static function pick(?string $site): ?string
    {
        $sites = self::all();
        $site = rtrim(trim((string) $site), '/');

        return in_array($site, $sites, true) ? $site : ($sites[0] ?? null);
    }
}
