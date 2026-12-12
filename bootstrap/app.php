<?php

use App\Http\Middleware\ChooseSite;
use App\Http\Middleware\EnsureJsonResponse;
use App\Http\Middleware\RequireApiKey;
use App\Http\Middleware\ServeCloudHosts;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Routing\Middleware\SubstituteBindings;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'json.response' => EnsureJsonResponse::class,
            'api.key' => RequireApiKey::class,
        ]);

        // The site is chosen (by the account or the API key) before route models
        // are found, so they come from it.
        $middleware->prependToPriorityList(
            before: SubstituteBindings::class,
            prepend: ChooseSite::class,
        );
        $middleware->prependToPriorityList(
            before: SubstituteBindings::class,
            prepend: RequireApiKey::class,
        );

        // TuxCMS Cloud's own addresses are matched before anything else.
        $middleware->prepend(ServeCloudHosts::class);

        $middleware->api(prepend: [
            EnsureJsonResponse::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
