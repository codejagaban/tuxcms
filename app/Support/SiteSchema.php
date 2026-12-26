<?php

namespace App\Support;

use App\Models\PageSection;
use App\Models\Site as SiteModel;

/**
 * A site's own section types and enquiry kinds, kept with the site and
 * written the way a theme's theme.json writes them:
 *
 *     {
 *       "sections": { "<type>": { "label": "...", "fields": { ... }, "defaults": { ... } } },
 *       "enquiries": { "<kind>": { "label": "Booking", "plural": "Bookings" } }
 *     }
 *
 * It is how a site built elsewhere (Next.js, Astro) gives its editors the
 * sections its own pages draw. A theme declares its types in theme.json; a
 * site with no theme, as every site in TuxCMS Cloud is, declares them here.
 */
class SiteSchema
{
    /** What a problem in the schema is reported against; see InvalidThemeManifest. */
    public const NAME = '(site)';

    private const KEYS = ['sections', 'enquiries'];

    /** @var array<int, array{sections: array, enquiries: array}> checked schemas, by site */
    private array $checked = [];

    /**
     * The section types the current site declares, keyed by type.
     *
     * @return array<string, array{label: string, blurb: string, fields: array, defaults: array}>
     */
    public static function sections(): array
    {
        return app(self::class)->current()['sections'];
    }

    /**
     * The kinds of enquiry the current site's forms send, keyed by kind.
     *
     * @return array<string, array{label: string, plural: string}>
     */
    public static function enquiries(): array
    {
        return app(self::class)->current()['enquiries'];
    }

    /** The schema as the site wrote it, or an empty one. */
    public static function raw(SiteModel $site): array
    {
        return [...array_fill_keys(self::KEYS, (object) []), ...($site->schema ?? [])];
    }

    /**
     * Check a schema, throwing InvalidThemeManifest with what is wrong.
     *
     * @return array{sections: array, enquiries: array}
     */
    public static function check(mixed $schema): array
    {
        if (! is_array($schema) || array_is_list($schema) && $schema !== []) {
            throw InvalidThemeManifest::for(self::NAME, null, 'the schema must be an object.');
        }
        if ($unknown = array_diff(array_keys($schema), self::KEYS)) {
            throw InvalidThemeManifest::for(self::NAME, null, 'unknown keys: '.implode(', ', $unknown).'. A site declares "sections" and "enquiries".');
        }

        return [
            'sections' => ThemeManifest::parse(self::NAME, (string) json_encode(['sections' => $schema['sections'] ?? []])),
            'enquiries' => ThemeManifest::parseEnquiries(self::NAME, $schema['enquiries'] ?? []),
        ];
    }

    /**
     * Save a checked schema on the site. Types its pages still hold cannot
     * be dropped: those sections would be left with nothing to edit them.
     */
    public static function save(SiteModel $site, array $schema): void
    {
        $checked = self::check($schema);

        $stranded = app(CurrentSite::class)->run($site, fn () => PageSection::query()
            ->whereIn('type', array_keys(self::for($site)['sections']))
            ->whereNotIn('type', array_keys($checked['sections']))
            ->distinct()->pluck('type'));

        if ($stranded->isNotEmpty()) {
            throw InvalidThemeManifest::for(self::NAME, null, 'pages still hold sections of the type '.$stranded->map(fn ($type) => "\"{$type}\"")->join(', ', ' and ').'. Remove those sections first, or keep the type.');
        }

        $site->forceFill(['schema' => array_filter(array_intersect_key($schema, array_flip(self::KEYS))) ?: null])->save();
        unset(app(self::class)->checked[$site->id]);
    }

    /** @return array{sections: array, enquiries: array} */
    public static function for(SiteModel $site): array
    {
        return app(self::class)->checked[$site->id] ??= self::check($site->schema ?? []);
    }

    private function current(): array
    {
        $current = app(CurrentSite::class);
        if (! $current->has()) {
            return ['sections' => [], 'enquiries' => []];
        }

        $id = $current->id();

        return $this->checked[$id] ??= self::check(SiteModel::query()->find($id)?->schema ?? []);
    }
}
