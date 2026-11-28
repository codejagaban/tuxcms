<?php

namespace App\Http\Middleware;

use App\Support\Access;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The Deployments screen exists only on the install that is the control panel
 * (TUXCMS_FLEET_PANEL), and only its overall admin can use it.
 */
class EnsureFleetPanel
{
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless(config('tuxcms.fleet.panel'), 404);
        abort_unless(Access::isOwner($request->user()), 403);

        return $next($request);
    }
}
