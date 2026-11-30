<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Outside the web/api groups on purpose: no session, cookies or CSRF on image responses.
        then: function (): void {
            \Illuminate\Support\Facades\Route::get('thumbs/{width}/{path}', \App\Http\Controllers\ImageThumbnailController::class)
                ->where(['width' => '[0-9]+', 'path' => '.+'])
                ->name('image.thumbnail');
        },
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->appendToGroup('api', \App\Http\Middleware\TickAutoAssignment::class);
        $middleware->alias(['anon.audit' => \App\Http\Middleware\AuditAnonymousApi::class]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // API clients always get JSON (401 "Unauthenticated."), never a redirect to a login page that does not exist.
        $exceptions->shouldRenderJsonWhen(fn ($request, $exception) => $request->is('api/*') || $request->expectsJson());
    })->create();
