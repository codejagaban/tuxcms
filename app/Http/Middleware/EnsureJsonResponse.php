<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureJsonResponse
{
    public function handle(Request $request, Closure $next): Response
    {
        // A plain HTML form post wants a page back, not JSON. Remember that
        // before every API answer is made JSON, for the endpoints that take
        // the site's own forms.
        $request->attributes->set('plain_form', ! $request->wantsJson() && ! $request->ajax());

        $request->headers->set('Accept', 'application/json');

        return $next($request);
    }
}
