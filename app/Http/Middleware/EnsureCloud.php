<?php

namespace App\Http\Middleware;

use App\Support\CurrentSite;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Routes that exist only in TuxCMS Cloud (signing up, sites, invitations), or
 * with `cloud:off`, only on a self-hosted install (publishing a static site,
 * the site's own mailbox, the control panel). Elsewhere they are not found.
 */
class EnsureCloud
{
    public function handle(Request $request, Closure $next, ?string $mode = null): Response
    {
        abort_unless(CurrentSite::cloud() === ($mode !== 'off'), 404);

        return $next($request);
    }
}
