# API access levels (`routes/api.php`)

| Level | Middleware | What it covers |
|---|---|---|
| **Public** | none | Sign-up / login / OTP flows, the catalog (GET only: services, packages, brands, categories, banners, pages, coupons, locations, rate items, ...), `frontend-content`, `checkout/calculate`, `coupons/validate`, Razorpay routes + webhook, push-notification device/inbox routes (they check the token themselves), app-version check. |
| **Shared** | `anon.audit` | Used by the customer app, the vendor app **and** the admin panel: `customers`, `partners`, `bookings`, `vendor-jobs`, wallets, `payments` / `payouts` (read + create), `saved-addresses`, `reviews`, `support-tickets` (read + create). Still open, but every request that carries no token is logged (see below). |
| **Admin only** | `auth:admin` | Everything that changes catalog content, admin accounts / roles / settings / login logs, dashboard + reports, notifications centre, media upload, booking accept / reject / assign / update / delete, partner KYC / status / suspend / impersonate / messages / membership / ID card / document review, vendor referrals, payout updates, wallet / ledger writes, customer + partner create / delete. |

Without an admin token the admin-only routes answer `401 {"message":"Unauthenticated."}`.

## Finding who still calls shared endpoints without a token

`App\Http\Middleware\AuditAnonymousApi` (alias `anon.audit`) never blocks a request. It writes one line per
route + client per 15 minutes to `storage/logs/laravel.log`:

```
Anonymous API access {"method":"GET","route":"api/v1/customers","ip":"...","user_agent":"..."}
```

Run the apps normally for a few days, then check the log:

* `user_agent` of the website / a mobile app that appears here does not send its token on that call. Fix that client first.
* Once a route no longer shows up, it can be moved into `auth:customer,partner,admin` (and, for per-user data such as
  `customers/{id}` and `partners/{id}`, given an ownership check so one user cannot read another user's record).

Deploying: run `php artisan route:clear` (or `php artisan optimize:clear`) on the server so the new routes load.
