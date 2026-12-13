<?php

namespace App\Http\Middleware;

use App\Models\Site;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Picks the site a signed-in request works on. A self-hosted install has one
 * site and needs nothing. In TuxCMS Cloud it is the site the person last
 * chose, or else the first they belong to; someone who belongs to no site is
 * turned away. The overall admin may work on any site.
 *
 * `ChooseSite:optional` lets an account on no site through with no site
 * chosen, for the routes that come before a site: who am I, signing out,
 * making a site, accepting an invitation.
 *
 * A suspended site answers only those routes, so its people can still see
 * why and move to another site. The overall admin is never turned away.
 */
class ChooseSite
{
    public function handle(Request $request, Closure $next, ?string $mode = null): Response
    {
        $user = $request->user();

        if (! CurrentSite::cloud() || ! $user) {
            return $next($request);
        }

        $chosen = self::siteOf($user);

        if ($chosen === null) {
            abort_unless($mode === 'optional', 403, 'This account does not belong to a site.');

            return $next($request);
        }

        abort_if($mode !== 'optional' && ! Access::isOwner($user) && Site::suspended((int) $chosen), 403, Site::SUSPENDED);

        app(CurrentSite::class)->set((int) $chosen);

        return $next($request);
    }

    /** The site the person works on: the one they last chose, or else their first. */
    public static function siteOf(User $user): ?int
    {
        $sites = Access::isOwner($user) ? Site::query()->pluck('id') : $user->siteIds();
        $chosen = $sites->contains($user->current_site_id) ? $user->current_site_id : $sites->first();

        return $chosen === null ? null : (int) $chosen;
    }
}
