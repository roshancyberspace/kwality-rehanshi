<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * Sliding-window limiter for OTP sends: at most MAX_SENDS requests per WINDOW_SECONDS.
 */
class OtpThrottle
{
    public const MAX_SENDS = 3;
    public const WINDOW_SECONDS = 60;

    /** Seconds the caller must wait before another OTP can be sent (0 = allowed now). */
    public static function wait(string $key): int
    {
        $hits = self::hits($key);

        if (count($hits) < self::MAX_SENDS) {
            return 0;
        }

        return max(1, (int) ceil(min($hits) + self::WINDOW_SECONDS - microtime(true)));
    }

    /** Records a send and returns the seconds before the next send is allowed (0 while sends remain). */
    public static function hit(string $key): int
    {
        $hits = self::hits($key);
        $hits[] = microtime(true);
        Cache::put(self::cacheKey($key), $hits, self::WINDOW_SECONDS + 5);

        return self::wait($key);
    }

    public static function tooManyResponse(int $wait, string $field = 'otp')
    {
        $message = 'You can request an OTP only '.self::MAX_SENDS." times per minute. Please try again in {$wait}s.";

        return response()->json([
            'message' => $message,
            'errors' => [$field => [$message]],
            'retry_after' => $wait,
        ], 429);
    }

    private static function hits(string $key): array
    {
        $cutoff = microtime(true) - self::WINDOW_SECONDS;

        return array_values(array_filter(
            (array) Cache::get(self::cacheKey($key), []),
            fn ($time) => $time > $cutoff,
        ));
    }

    private static function cacheKey(string $key): string
    {
        return 'otp_throttle_'.md5($key);
    }
}
