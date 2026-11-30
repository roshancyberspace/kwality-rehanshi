# Notification navigation & sound keys (customer + vendor apps)

Every push (FCM `data` payload) and every row of the notification list APIs carries the same keys,
so the apps can open the right screen when a notification is tapped.

| Key | Meaning | Example |
|---|---|---|
| `screen` | App screen to open | `BookingDetail`, `VendorJobDetail` |
| `route` | Deep-link path for that screen (tab appended as `?tab=`) | `/bookings/12?tab=extra_items` |
| `entity_type` | `booking`, `job`, `package`, `coupon`, `payout`, `partner`, `referral`, `support_ticket` or empty | `booking` |
| `entity_id` | Id / number of that entity (empty when the screen has none) | `12` |
| `tab` | Optional tab inside the screen | `extra_items`, `kyc` |
| `action_type` | What happened | `job_assigned`, `booking_confirmed` |
| `alert_type` | `order` for loud new-order alerts, otherwise empty | `order` |
| `sound` | `order_alert` (loud, new job) or `default` | `order_alert` |
| `notification_id` | Id of the notification row (to mark it read) | `62` |
| `click_action` | Always `FLUTTER_NOTIFICATION_CLICK` | |

All values in the push `data` payload are strings.

## Screens

Customer: `Home`, `BookingDetail`, `PackageDetail`, `Offers`, `SupportTicket`, `Notifications`
Vendor: `VendorDashboard`, `VendorJobDetail`, `VendorWallet`, `VendorProfile` (`tab=kyc`), `VendorReferrals`, `VendorHelp`

| Event | Screen | Entity |
|---|---|---|
| Booking confirmed / started / completed / cancelled (customer) | `BookingDetail` | booking |
| Extra items added (customer) | `BookingDetail`, `tab=extra_items` | booking |
| New coupon (customer) | `Offers` | coupon (code) |
| New service package (customer) | `PackageDetail` | package |
| New job assigned (vendor, loud alert) | `VendorJobDetail` | job |
| Job started / completed (vendor) | `VendorJobDetail` | job |
| KYC approved (vendor) | `VendorProfile`, `tab=kyc` | partner |
| Payout cleared (vendor) | `VendorWallet` | payout |
| Admin campaign without a screen | `Home` / `VendorDashboard` | none |

If a notification has no `screen` but carries ids (`booking_id`, `job_id`, `package_id`, `coupon_code`, `payout_id`, ...)
the server picks the screen from those ids.

## APIs

`GET /api/v1/mobile/customers/notifications` and `GET /api/v1/mobile/vendors/notifications`, and the
`PATCH .../notifications/{id}/read` responses, return each notification with:

```json
{
  "id": 62,
  "title": "Booking Confirmed #HC-261114-0003",
  "screen": "BookingDetail",
  "route": "/bookings/3",
  "entity_type": "booking",
  "entity_id": "3",
  "tab": "",
  "action_type": "booking_confirmed",
  "alert_type": "",
  "sound": "default",
  "notification_id": "62",
  "is_read": true,
  "navigation": {
    "screen": "BookingDetail", "route": "/bookings/3", "entity_type": "booking", "entity_id": "3",
    "tab": "", "action_type": "booking_confirmed", "alert_type": "", "sound": "default",
    "params": { "booking_id": "3", "booking_no": "HC-261114-0003", "customer_id": "1" }
  }
}
```

The existing fields (`title`, `message`, `metadata`, `read_at`, ...) are unchanged; the keys above are additions.
`navigation.params` holds the related ids (`booking_id`, `booking_no`, `job_id`, `job_no`, `package_id`, `coupon_code`,
`payout_id`, `ticket_no`, ...) that were stored with the notification.

## Sound

New-job alerts for vendors are sent with `alert_type=order` and `sound=order_alert`. For the loud sound on Android the
vendor app must create a high-importance notification channel and its id must be set in `FCM_ORDER_ALERT_CHANNEL`
(`config/services.php`); with the channel unset the app's default channel and default sound are used, because Android
drops notifications addressed to a channel the app does not have. On iOS the `order_alert.caf` file must be bundled in the app.
All other notifications use the default sound.
