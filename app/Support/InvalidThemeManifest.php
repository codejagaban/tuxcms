<?php

namespace App\Support;

use RuntimeException;

/** A theme's theme.json cannot be used. The message names the theme, and the section type when there is one. */
class InvalidThemeManifest extends RuntimeException
{
    public static function for(string $theme, ?string $type, string $problem): self
    {
        // A site's own schema (App\Support\SiteSchema) is checked by the same rules.
        $named = $theme === SiteSchema::NAME ? "This site's schema" : "Theme \"{$theme}\"";
        $where = $type === null ? $named : "{$named}, section type \"{$type}\"";

        return new self("{$where}: {$problem}");
    }
}
