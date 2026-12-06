<?php

namespace App\Support;

use App\Models\WaitlistSignup;

/**
 * The waitlist: a form that asks for an email address and keeps a list of
 * them to export, with no message and no notification email. It is its own
 * kind of form, apart from the inbox's enquiries.
 *
 * A site has one when a theme it uses says so in its theme.json:
 *
 *     "waitlist": true
 *
 * Its form posts `email` (and `name`, if it asks) to /api/v1/waitlist.
 */
class Waitlist
{
    /** Whether the site's forms may add to the list. */
    public static function open(): bool
    {
        foreach (Site::themesInUse() as $theme) {
            if (ThemeManifest::hasWaitlist($theme)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Whether the dashboard shows the list: the site takes signups, or holds
     * some from a theme it used before.
     */
    public static function shown(): bool
    {
        return self::open() || WaitlistSignup::query()->exists();
    }
}
