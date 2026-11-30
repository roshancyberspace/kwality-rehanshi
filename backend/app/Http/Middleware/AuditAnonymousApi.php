<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * Records requests to "shared" endpoints (used by the customer/vendor apps as well as the admin panel) that arrive
 * without any Bearer token. It never blocks anything: it only shows which clients still call these endpoints
 * anonymously, so they can be locked down later without breaking a live app.
 * Look for "Anonymous API access" in storage/logs/laravel.log. One line per route/client per 15 minutes.
 */
class AuditAnonymousApi
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->bearerToken() && ! $request->input('token') && ! $request->query('token')) {
            $route = $request->route()?->uri() ?? $request->path();
            $agent = substr((string) $request->userAgent(), 0, 80);
            $key = 'anon_api_audit:'.md5($request->method().$route.$agent);

            if (Cache::add($key, 1, now()->addMinutes(15))) {
                Log::warning('Anonymous API access', [
                    'method' => $request->method(),
                    'route' => $route,
                    'ip' => $request->ip(),
                    'user_agent' => $agent,
                ]);
            }
        }

        return $next($request);
    }
}
