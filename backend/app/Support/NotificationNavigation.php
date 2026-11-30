<?php

namespace App\Support;

use App\Models\AdminNotification;

/**
 * Navigation keys for customer / vendor notifications, so the mobile apps know where to go when a push
 * (or a row in the notification list) is tapped. The same keys are sent in the FCM `data` payload and in the
 * notification list APIs.
 *
 *  screen       app screen name (BookingDetail, VendorJobDetail, VendorWallet, ...)
 *  route        deep-link path for that screen (e.g. /bookings/12, /vendor/jobs/5)
 *  entity_type  booking | job | package | coupon | payout | partner | referral | support_ticket | ''
 *  entity_id    id (or number) of that entity; '' when the screen has no entity
 *  tab          optional tab to open on the screen
 *  action_type  what happened (booking_confirmed, job_assigned, ...)
 *  sound        order_alert (loud new-order alert) | default
 */
class NotificationNavigation
{
    /**
     * Keys the apps can rely on being present (as strings) in every notification.
     */
    public const KEYS = ['screen', 'route', 'entity_type', 'entity_id', 'tab', 'action_type', 'sound', 'alert_type'];

    /**
     * @param  array<string, mixed>  $data       push data or notification metadata
     * @param  string                $recipient  customer | partner (vendor)
     * @return array<string, string>
     */
    public static function resolve(array $data, string $recipient): array
    {
        $recipient = in_array($recipient, ['partner', 'vendor'], true) ? 'partner' : 'customer';
        $get = fn (string $key) => ($value = $data[$key] ?? null) !== null && $value !== '' && is_scalar($value) ? (string) $value : '';

        $screen = $get('screen');
        $actionType = $get('action_type');

        if ($screen === '') {
            $screen = match (true) {
                $recipient === 'partner' && ($get('job_id') !== '' || $get('job_no') !== '' || $get('booking_id') !== '') => 'VendorJobDetail',
                $recipient === 'customer' && ($get('booking_id') !== '' || $get('booking_no') !== '') => 'BookingDetail',
                $get('package_id') !== '' => 'PackageDetail',
                $get('coupon_id') !== '' || $get('coupon_code') !== '' => 'Offers',
                $get('payout_id') !== '' => 'VendorWallet',
                $get('kyc_status') !== '' => 'VendorProfile',
                $get('ticket_id') !== '' || $get('ticket_no') !== '' => $recipient === 'partner' ? 'VendorHelp' : 'SupportTicket',
                $get('referral_id') !== '' => 'VendorReferrals',
                default => $recipient === 'partner' ? 'VendorDashboard' : 'Home',
            };
        }

        [$entityType, $entityId, $route] = match ($screen) {
            'BookingDetail' => self::booking($get),
            'VendorJobDetail' => self::job($get),
            'PackageDetail' => ['package', $get('package_id'), $get('package_id') !== '' ? '/packages/'.$get('package_id') : '/home'],
            'Offers' => ['coupon', $get('coupon_code') ?: $get('coupon_id'), '/offers'],
            'VendorWallet' => ['payout', $get('payout_id'), '/vendor/wallet'],
            'VendorProfile' => ['partner', $get('partner_id'), '/vendor/profile'],
            'VendorReferrals' => ['referral', $get('referral_id'), '/vendor/referrals'],
            'SupportTicket' => ['support_ticket', $get('ticket_id') ?: $get('ticket_no'), '/support'],
            'VendorHelp' => ['support_ticket', $get('ticket_id') ?: $get('ticket_no'), '/vendor/help'],
            'Notifications' => ['', '', $recipient === 'partner' ? '/vendor/notifications' : '/notifications'],
            'VendorDashboard' => ['', '', '/vendor/dashboard'],
            default => ['', '', $recipient === 'partner' ? '/vendor/dashboard' : '/home'],
        };

        $tab = $get('tab');
        if ($tab !== '' && $route !== '') {
            $route .= '?tab='.rawurlencode($tab);
        }

        $alertType = $get('alert_type');

        return [
            'screen' => $screen,
            'route' => $route,
            'entity_type' => $entityType,
            'entity_id' => (string) $entityId,
            'tab' => $tab,
            'action_type' => $actionType !== '' ? $actionType : 'general',
            'alert_type' => $alertType,
            'sound' => $alertType === 'order' ? 'order_alert' : 'default',
        ];
    }

    /**
     * Navigation for a stored notification (list APIs, campaign pushes). Metadata written when the notification was
     * created is used first, then keys are inferred from the ids it carries.
     *
     * @return array<string, string>
     */
    public static function forNotification(AdminNotification $notification, string $recipient): array
    {
        $metadata = is_array($notification->metadata) ? $notification->metadata : [];
        $deepLink = is_array($metadata['deep_link_data'] ?? null) ? $metadata['deep_link_data'] : [];

        return self::resolve(array_merge($metadata, $deepLink), $recipient);
    }

    private static function booking(callable $get): array
    {
        $id = $get('booking_id') ?: $get('booking_no');

        return ['booking', $id, $id !== '' ? '/bookings/'.$id : '/bookings'];
    }

    private static function job(callable $get): array
    {
        $id = $get('job_id') ?: $get('job_no') ?: $get('booking_id');

        return ['job', $id, $id !== '' ? '/vendor/jobs/'.$id : '/vendor/jobs'];
    }
}
