<?php

namespace App\Support;

use App\Models\Partner;

/**
 * Assigned professional's photo for the customer's booking screens (website + customer app).
 * Shown only while the booking is active (same rule as partner_phone). Both keys are additive:
 *   partner_photo      stored path, same format as partners.profile_picture (e.g. "profile-pictures/x.jpg")
 *   partner_photo_url  absolute URL, ready to load in an app
 */
class BookingPartnerPhoto
{
    public static function isVisible(?int $partnerId, ?string $status): bool
    {
        return $partnerId && preg_match('/cancel|reject|complete/i', (string) $status) !== 1;
    }

    /**
     * @return array{partner_photo: ?string, partner_photo_url: ?string}
     */
    public static function fields(?Partner $partner): array
    {
        $path = $partner?->profile_picture;
        $path = is_string($path) && trim($path) !== '' ? trim($path) : null;

        return [
            'partner_photo' => $path,
            'partner_photo_url' => $path ? self::url($path) : null,
        ];
    }

    private static function url(string $path): string
    {
        if (preg_match('#^(https?:)?//#i', $path)) {
            return $path;
        }

        // Files live under public/ (profile-pictures/, documents/...); "storage/" paths are already web paths too.
        return url('/'.ltrim($path, '/'));
    }
}
