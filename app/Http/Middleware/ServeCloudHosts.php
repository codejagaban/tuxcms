<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * TuxCMS Cloud answers on two addresses of its own, set in config
 * tuxcms.hosts. The API address drops the /api prefix, so
 * api.tuxcms.com/v1/public/posts is /api/v1/public/posts here; the dashboard
 * address opens the dashboard. It runs first of all, before the route is
 * found, so everything after it (CORS included) sees the usual /api path.
 */
class ServeCloudHosts
{
    public function handle(Request $request, Closure $next): Response
    {
        $host = strtolower($request->getHost());
        $hosts = array_map(fn ($value) => $value ? strtolower($value) : null, (array) config('tuxcms.hosts'));

        if ($hosts['api'] && $host === $hosts['api']) {
            $path = $request->path();

            if ($path === '/') {
                return response()->json([
                    'name' => 'TuxCMS API',
                    'version' => 'v1',
                    'docs' => 'https://docs.tuxcms.com',
                ]);
            }

            if (! str_starts_with($path, 'api/')) {
                $request = $this->at($request, '/api'.$request->getRequestUri());
            }
        }

        if ($hosts['app'] && $host === $hosts['app'] && $request->path() === '/') {
            return redirect('/admin/');
        }

        return $next($request);
    }

    /** The same request, for another path on this app. */
    private function at(Request $request, string $uri): Request
    {
        $moved = $request->duplicate(server: array_merge($request->server->all(), ['REQUEST_URI' => $uri]));
        app()->instance('request', $moved);

        return $moved;
    }
}
