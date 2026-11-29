<?php

namespace App\Http\Middleware;

use App\Support\Fleet;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets through only requests signed by the control panel with this install's
 * fleet key. Everything else, including every request to an install with no
 * key, gets a plain 404, so the endpoints give nothing away.
 */
class VerifyFleetSignature
{
    public function handle(Request $request, Closure $next): Response
    {
        $signed = Fleet::verify(
            $request->method(),
            $request->path(),
            $request->getContent(),
            $request->header('X-Tux-Timestamp'),
            $request->header('X-Tux-Nonce'),
            $request->header('X-Tux-Signature'),
        );

        abort_unless($signed, 404);

        return $next($request);
    }
}
