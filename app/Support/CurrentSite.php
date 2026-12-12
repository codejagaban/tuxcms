<?php

namespace App\Support;

use App\Models\Site as SiteModel;
use Closure;
use RuntimeException;

/**
 * The site this request, command or job is working on. Every content query
 * is filtered to it (see App\Models\Concerns\BelongsToSite).
 *
 * A self-hosted install has one site, which is used when none was chosen. In
 * TuxCMS Cloud the site must always be chosen, from the API key or the
 * signed-in person; reading content without one fails instead of mixing sites.
 */
class CurrentSite
{
    private ?int $id = null;

    private ?int $only = null;

    public function set(SiteModel|int $site): void
    {
        $this->id = $site instanceof SiteModel ? $site->getKey() : $site;
    }

    public function forget(): void
    {
        $this->id = null;
    }

    public function has(): bool
    {
        return $this->id !== null || ! self::cloud();
    }

    public function id(): int
    {
        if ($this->id !== null) {
            return $this->id;
        }

        if (self::cloud()) {
            throw new RuntimeException('No site is chosen. In TuxCMS Cloud, content can only be read for a chosen site.');
        }

        return $this->only ??= SiteModel::query()->orderBy('id')->value('id')
            ?? throw new RuntimeException('This install has no site. Run the migrations.');
    }

    /** Work on another site for the length of the callback, then go back. */
    public function run(SiteModel|int $site, Closure $callback): mixed
    {
        $before = $this->id;
        $this->set($site);

        try {
            return $callback();
        } finally {
            $this->id = $before;
        }
    }

    public static function cloud(): bool
    {
        return (bool) config('tuxcms.cloud');
    }
}
