<?php

namespace App\Support;

use App\Models\JobApplication;
use App\Models\JobPost;
use App\Models\Post;
use App\Models\Setting;

/**
 * The parts of the dashboard a site may not need: the blog, and jobs with
 * their applications. A site that does not use one is not shown it.
 *
 * Each follows its setting (`feature_blog`, `feature_jobs`), "1" for shown
 * and "0" for hidden, which an admin sets under Settings. A site that has
 * never chosen is shown a part once it holds something of that kind, so a
 * site with posts or vacancies keeps them in its menu and one with neither
 * starts without.
 *
 * This only decides what the dashboard lists. The API and the built site
 * carry on as they are. The waitlist follows the theme; see Waitlist.
 */
class Features
{
    public const ALL = ['blog', 'jobs'];

    /** The setting that holds a site's choice for a feature. */
    public static function setting(string $feature): string
    {
        return 'feature_'.$feature;
    }

    /** Whether the dashboard shows the feature on this site. */
    public static function shown(string $feature): bool
    {
        $chosen = Setting::getString(self::setting($feature));

        return $chosen === null ? self::inUse($feature) : $chosen !== '0';
    }

    /**
     * Every feature and whether it is shown, as the dashboard reads it.
     *
     * @return array<string, bool>
     */
    public static function all(): array
    {
        $shown = [];
        foreach (self::ALL as $feature) {
            $shown[$feature] = self::shown($feature);
        }

        return $shown;
    }

    /** Whether the site holds anything of this kind. */
    private static function inUse(string $feature): bool
    {
        return match ($feature) {
            'blog' => Post::query()->exists(),
            'jobs' => JobPost::query()->exists() || JobApplication::query()->exists(),
            default => false,
        };
    }
}
