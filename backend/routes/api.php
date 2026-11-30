<?php

use App\Http\Controllers\Api\AdminDashboardController;
use App\Http\Controllers\Api\AdminNotificationController;
use App\Http\Controllers\Api\AdminUserController;
use App\Http\Controllers\Api\AppContentController;
use App\Http\Controllers\Api\BrandController;
use App\Http\Controllers\Api\KycDocumentController;
use App\Http\Controllers\Api\BookingLedgerController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\ChatbotController;
use App\Http\Controllers\Api\ChatbotSessionController;
use App\Http\Controllers\Api\CouponController;
use App\Http\Controllers\Api\CustomerAuthController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\CustomerPortalController;
use App\Http\Controllers\Api\GuestCartAuthController;
use App\Http\Controllers\Api\CustomerWalletController;
use App\Http\Controllers\Api\FrontendContentController;
use App\Http\Controllers\Api\MobileBannerController;
use App\Http\Controllers\Api\MobileNotificationController;
use App\Http\Controllers\Api\PartnerController;
use App\Http\Controllers\Api\PartnerKycController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PayoutController;
use App\Http\Controllers\Api\ReviewController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\SavedAddressController;
use App\Http\Controllers\Api\ServiceController;
use App\Http\Controllers\Api\SubServiceController;
use App\Http\Controllers\Api\ServiceLocationController;
use App\Http\Controllers\Api\ServicePackageController;
use App\Http\Controllers\Api\ServicePackageSectionController;
use App\Http\Controllers\Api\SettingController;
use App\Http\Controllers\Api\SupportTicketController;
use App\Http\Controllers\Api\TestimonialController;
use App\Http\Controllers\Api\RateItemController;
use App\Http\Controllers\Api\VendorJobController;
use App\Http\Controllers\Api\VendorReferralController;
use App\Http\Controllers\Api\VendorWalletController;
use App\Http\Controllers\Api\WalletTransactionController;
use App\Http\Controllers\Api\AccountDeletionController;
use App\Http\Controllers\Api\LoginLogController;
use App\Http\Controllers\Api\PageController;
use App\Http\Controllers\Api\AppVersionController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    /*
    |--------------------------------------------------------------------------
    | Access levels
    |--------------------------------------------------------------------------
    |  PUBLIC   no login: sign-up / login / OTP flows, the catalog (read only), checkout price, payment webhook.
    |  SHARED   used by the customer and vendor apps (and the admin panel): left open for now, but every request
    |           that carries no token is recorded by `anon.audit` so it can be locked down safely later.
    |  ADMIN    `auth:admin`: admin panel only. Never reachable without an admin token.
    |--------------------------------------------------------------------------
    */

    Route::middleware('auth:customer')->group(function () {
        Route::get('customers/me', [CustomerAuthController::class, 'me']);
        Route::get('customers/me/bookings', [CustomerPortalController::class, 'bookings']);
        Route::get('customers/me/reviews', [CustomerPortalController::class, 'reviews']);
        Route::get('customers/me/wallet', [CustomerPortalController::class, 'wallet']);
        Route::get('customers/me/wallet-transactions', [CustomerPortalController::class, 'walletTransactions']);
        Route::get('customers/me/saved-addresses', [CustomerPortalController::class, 'savedAddresses']);
        Route::post('customers/me/support-tickets', [SupportTicketController::class, 'raiseFromCustomer']);
    });

    Route::middleware('auth:partner')->group(function () {
        Route::get('partners/me', [PartnerKycController::class, 'me']);
        Route::get('partners/me/support-tickets', [SupportTicketController::class, 'partnerTickets']);
        Route::get('partners/me/referrals', [VendorReferralController::class, 'mine']);
        Route::post('partners/me/referrals/redeem', [VendorReferralController::class, 'redeem'])->middleware('throttle:10,1');
        Route::post('partners/me/support-tickets', [SupportTicketController::class, 'raiseFromPartner']);
    });

    Route::middleware('auth:admin')->group(function () {
        Route::get('admin-users/me', [AdminUserController::class, 'me']);
    });

    // ----- PUBLIC -----
    Route::get('frontend-content', [FrontendContentController::class, 'index']);
    Route::get('invoice-signature', [SettingController::class, 'invoiceSignature']);
    Route::get('company-contact', [SettingController::class, 'companyContact']);
    Route::get('pages/slug/{slug}', [PageController::class, 'bySlug']);
    Route::post('coupons/validate', [CouponController::class, 'validateCode']);

    // Catalog content: anyone can read it, only an admin can add / change / delete it.
    $catalog = [
        'pages' => PageController::class,
        'categories' => CategoryController::class,
        'services' => ServiceController::class,
        'sub-services' => SubServiceController::class,
        'service-packages' => ServicePackageController::class,
        'brands' => BrandController::class,
        'mobile-banners' => MobileBannerController::class,
        'testimonials' => TestimonialController::class,
        'kyc-documents' => KycDocumentController::class,
        'service-package-sections' => ServicePackageSectionController::class,
        'rate-items' => RateItemController::class,
        'locations' => ServiceLocationController::class,
        'app-content' => AppContentController::class,
        'coupons' => CouponController::class,
    ];
    foreach ($catalog as $uri => $controller) {
        Route::apiResource($uri, $controller)->only(['index', 'show']);
    }
    Route::middleware('auth:admin')->group(function () use ($catalog) {
        foreach ($catalog as $uri => $controller) {
            Route::apiResource($uri, $controller)->only(['store', 'update', 'destroy']);
        }
    });

    // Sign-up / login / OTP flows.
    Route::post('customers/register', [CustomerAuthController::class, 'register']);
    Route::post('customers/register/send-otp', [CustomerAuthController::class, 'sendSignupOtp']);
    Route::post('customers/register/verify-otp', [CustomerAuthController::class, 'verifySignupOtp']);
    Route::post('customers/check-availability', [CustomerAuthController::class, 'checkAvailability']);
    Route::post('customers/login', [CustomerAuthController::class, 'login']);
    Route::post('customers/login/send-otp', [CustomerAuthController::class, 'sendLoginOtp']);
    Route::post('customers/login/verify-otp', [CustomerAuthController::class, 'verifyLoginOtp']);
    Route::post('customers/guest-cart/check', [GuestCartAuthController::class, 'checkIdentifier']);
    Route::post('customers/guest-cart/send-otp', [GuestCartAuthController::class, 'sendOtp']);
    Route::post('customers/guest-cart/verify-otp', [GuestCartAuthController::class, 'verifyOtp']);
    Route::post('customers/guest-cart/complete-registration', [GuestCartAuthController::class, 'completeRegistration']);
    Route::post('customers/session', [CustomerAuthController::class, 'session']);
    Route::post('customers/logout', [CustomerAuthController::class, 'logout']);
    Route::post('customers/password/send-otp', [CustomerAuthController::class, 'sendPasswordOtp']);
    Route::post('customers/password/verify-otp', [CustomerAuthController::class, 'verifyPasswordOtp']);
    Route::post('customers/password/reset', [CustomerAuthController::class, 'resetPassword']);

    // ----- SHARED (customer app, vendor app, admin panel) -----
    Route::middleware('anon.audit')->group(function () {
        Route::get('customers/{customer}/overview', [CustomerController::class, 'overview']);
        Route::patch('customers/{customer}/password', [CustomerController::class, 'updatePassword']);
        Route::post('customers/{customer}/profile-picture', [CustomerController::class, 'uploadProfilePicture']);
        Route::apiResource('customers', CustomerController::class)->only(['index', 'show', 'update']);
        Route::apiResource('customer-wallets', CustomerWalletController::class)->only(['index', 'show']);
        Route::apiResource('saved-addresses', SavedAddressController::class);
        Route::apiResource('partners', PartnerController::class)->only(['index', 'show', 'update']);
    });

    // Vendor sign-up / login / OTP flows and other public vendor routes.
    Route::get('partners-kyc/requirements', [PartnerKycController::class, 'requirements']);
    Route::post('partners/register', [PartnerKycController::class, 'register']);
    Route::post('partners/check-availability', [PartnerKycController::class, 'checkAvailability']);
    Route::post('partners/login', [PartnerKycController::class, 'login']);
    Route::post('partners/session', [PartnerKycController::class, 'session']);
    Route::post('partners/logout', [PartnerKycController::class, 'logout']);
    Route::post('partners/password/send-otp', [PartnerKycController::class, 'sendPasswordOtp'])->middleware('throttle:10,1');
    Route::post('partners/password/verify-otp', [PartnerKycController::class, 'verifyPasswordOtp'])->middleware('throttle:10,1');
    Route::post('partners/password/reset', [PartnerKycController::class, 'resetPassword'])->middleware('throttle:10,1');
    Route::post('account-deletion/send-otp', [AccountDeletionController::class, 'sendOtp']);
    Route::post('account-deletion/confirm', [AccountDeletionController::class, 'confirmDeletion']);

    // Push-notification device + inbox routes (they validate the customer / vendor token themselves).
    Route::post('mobile/customers/device-token', [MobileNotificationController::class, 'registerCustomerDevice']);
    Route::delete('mobile/customers/device-token', [MobileNotificationController::class, 'unregisterCustomerDevice']);
    Route::get('mobile/customers/notifications', [MobileNotificationController::class, 'customerNotifications']);
    Route::patch('mobile/customers/notifications/{notification}/read', [MobileNotificationController::class, 'markCustomerNotificationRead']);
    Route::post('mobile/vendors/device-token', [MobileNotificationController::class, 'registerVendorDevice']);
    Route::delete('mobile/vendors/device-token', [MobileNotificationController::class, 'unregisterVendorDevice']);
    Route::get('mobile/vendors/notifications', [MobileNotificationController::class, 'vendorNotifications']);
    Route::patch('mobile/vendors/notifications/{notification}/read', [MobileNotificationController::class, 'markVendorNotificationRead']);
    Route::get('partners/{partner}/public-profile', [PartnerController::class, 'publicProfile']);
    Route::get('partners/{partner}/profile-picture-data', [PartnerController::class, 'profilePictureData'])->middleware('throttle:60,1');

    Route::middleware('anon.audit')->group(function () {
        Route::get('partners/{partner}/overview', [PartnerController::class, 'overview']);
        Route::patch('partners/{partner}/availability', [PartnerController::class, 'updateAvailability']);
        Route::patch('partners/{partner}/password', [PartnerController::class, 'updatePassword']);
        Route::post('partners/{partner}/bank-accounts', [PartnerController::class, 'addBankAccount']);
        Route::put('partners/{partner}/bank-accounts/{accountId}', [PartnerController::class, 'updateBankAccount']);
        Route::patch('partners/{partner}/bank-accounts/{accountId}/active', [PartnerController::class, 'activateBankAccount']);
        Route::post('partners/{partner}/profile-picture', [PartnerController::class, 'uploadProfilePicture']);
        Route::post('partners/{partner}/documents', [PartnerController::class, 'uploadDocument']);

        Route::post('vendor-jobs/{vendorJob}/photos', [VendorJobController::class, 'uploadPhotos']);
        Route::post('vendor-jobs/{vendorJob}/media-chunk', [VendorJobController::class, 'uploadMediaChunk']);
        Route::apiResource('vendor-jobs', VendorJobController::class)->only(['index', 'show', 'update']);
        Route::apiResource('vendor-wallets', VendorWalletController::class)->only(['index', 'show']);
        Route::apiResource('wallet-transactions', WalletTransactionController::class)->only(['index', 'show']);

        Route::apiResource('bookings', BookingController::class)->only(['index', 'show', 'store']);
        Route::get('bookings/{booking}/invoice', [\App\Http\Controllers\Api\InvoiceController::class, 'show']);
        Route::post('bookings/{booking}/cancel', [BookingController::class, 'cancel']);
        Route::post('bookings/{booking}/extra-items/approve', [BookingController::class, 'approveExtraItems']);
        Route::post('bookings/{booking}/extra-items/reject', [BookingController::class, 'rejectExtraItems']);
        Route::apiResource('booking-ledgers', BookingLedgerController::class)->only(['index', 'show']);
        Route::apiResource('payments', PaymentController::class)->only(['index', 'show', 'store']);
        Route::apiResource('payouts', PayoutController::class)->only(['index', 'show', 'store']);
        Route::apiResource('reviews', ReviewController::class);
        Route::apiResource('support-tickets', SupportTicketController::class)->only(['index', 'show', 'store']);
    });

    // Online payments (the webhook is called by Razorpay itself, so it must stay public).
    Route::post('payments/razorpay/verify', [\App\Http\Controllers\Api\PaymentVerificationController::class, 'verifyRazorpay'])->middleware('throttle:30,1');
    Route::post('payments/razorpay/order', [\App\Http\Controllers\Api\PaymentVerificationController::class, 'createRazorpayOrder'])->middleware('throttle:20,1');
    Route::post('payments/razorpay/complete', [\App\Http\Controllers\Api\PaymentVerificationController::class, 'completeRazorpayOrder'])->middleware('throttle:30,1');
    Route::post('payments/razorpay/webhook', [\App\Http\Controllers\Api\PaymentVerificationController::class, 'razorpayWebhook']);

    // Website AI chatbot (the random session_key identifies the visitor's own chat).
    Route::post('chatbot/session', [ChatbotController::class, 'start'])->middleware('throttle:20,1');
    Route::post('chatbot/message', [ChatbotController::class, 'message'])->middleware('throttle:40,1');
    Route::get('chatbot/session/{sessionKey}/messages', [ChatbotController::class, 'messages'])->middleware('throttle:60,1');

    Route::post('contact-inquiries', [SupportTicketController::class, 'submitContactInquiry']);
    Route::post('checkout/calculate', [BookingController::class, 'calculateCheckout']);
    Route::post('admin-users/login', [AdminUserController::class, 'login']);
    Route::match(['get', 'post'], 'app-version/check', [AppVersionController::class, 'check']);
    Route::match(['get', 'post'], 'mobile/app-version/check', [AppVersionController::class, 'check']);

    // ----- ADMIN ONLY -----
    Route::middleware('auth:admin')->group(function () {
        // Admin accounts, roles, settings, security logs.
        Route::patch('admin-users/{adminUser}/password', [AdminUserController::class, 'updatePassword']);
        Route::apiResource('admin-users', AdminUserController::class);
        Route::apiResource('roles', RoleController::class);
        Route::apiResource('settings', SettingController::class);
        Route::post('login-logs/{loginLog}/block', [LoginLogController::class, 'block']);
        Route::post('login-logs/{loginLog}/unblock', [LoginLogController::class, 'unblock']);
        Route::apiResource('login-logs', LoginLogController::class);

        // Dashboard, reports, notifications centre, uploads.
        // AI chatbot sessions.
        Route::get('chatbot-sessions', [ChatbotSessionController::class, 'index']);
        Route::get('chatbot-sessions/{id}', [ChatbotSessionController::class, 'show']);
        Route::match(['put', 'patch'], 'chatbot-sessions/{id}', [ChatbotSessionController::class, 'update']);
        Route::delete('chatbot-sessions/{id}', [ChatbotSessionController::class, 'destroy']);
        Route::post('chatbot-sessions/{id}/reply', [ChatbotSessionController::class, 'reply']);

        Route::get('admin/dashboard', [AdminDashboardController::class, 'dashboard']);
        Route::get('admin/reports', [AdminDashboardController::class, 'reports']);
        Route::get('notifications-summary', [AdminNotificationController::class, 'summary']);
        Route::post('notifications/mark-all-read', [AdminNotificationController::class, 'markAllRead']);
        Route::get('notifications/{notification}/report', [AdminNotificationController::class, 'report']);
        Route::post('notifications/{notification}/resend', [AdminNotificationController::class, 'resend']);
        Route::apiResource('notifications', AdminNotificationController::class);
        Route::post('media/upload', [AppContentController::class, 'uploadMedia']);

        // Vendor / customer administration.
        Route::apiResource('customers', CustomerController::class)->only(['store', 'destroy']);
        Route::apiResource('partners', PartnerController::class)->only(['store', 'destroy']);
        Route::post('partners/{partner}/approve-kyc', [PartnerKycController::class, 'approve']);
        Route::post('partners/{partner}/reject-kyc', [PartnerKycController::class, 'reject']);
        Route::patch('partners/{partner}/status', [PartnerController::class, 'updateStatus']);
        Route::post('partners/{partner}/suspend', [PartnerController::class, 'suspend']);
        Route::post('partners/{partner}/impersonate', [PartnerController::class, 'impersonate']);
        Route::post('partners/{partner}/send-message', [PartnerController::class, 'sendMessage']);
        Route::patch('partners/{partner}/membership', [PartnerController::class, 'updateMembership']);
        Route::patch('partners/{partner}/id-card', [PartnerController::class, 'updateIdCard']);
        Route::patch('partners/{partner}/documents/{index}/verify', [PartnerController::class, 'verifyDocument']);
        Route::patch('partners/{partner}/documents/{index}/reject', [PartnerController::class, 'rejectDocument']);

        // Bookings, jobs, money.
        Route::apiResource('bookings', BookingController::class)->only(['update', 'destroy']);
        Route::post('bookings/{booking}/accept', [BookingController::class, 'accept']);
        Route::post('bookings/{booking}/reject', [BookingController::class, 'reject']);
        Route::post('bookings/{booking}/assign', [BookingController::class, 'assign']);
        Route::apiResource('vendor-jobs', VendorJobController::class)->only(['store', 'destroy']);
        Route::apiResource('vendor-wallets', VendorWalletController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('customer-wallets', CustomerWalletController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('wallet-transactions', WalletTransactionController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('booking-ledgers', BookingLedgerController::class)->only(['store', 'update', 'destroy']);
        Route::apiResource('payments', PaymentController::class)->only(['update', 'destroy']);
        Route::post('payouts/{payout}/paypal-retry', [PayoutController::class, 'paypalRetry']);
        Route::post('payouts/{payout}/paypal-refresh', [PayoutController::class, 'paypalRefresh']);
        Route::apiResource('payouts', PayoutController::class)->only(['update', 'destroy']);
        Route::post('vendor-referrals/{vendorReferral}/approve', [VendorReferralController::class, 'approve']);
        Route::post('vendor-referrals/{vendorReferral}/reject', [VendorReferralController::class, 'reject']);
        Route::post('vendor-referrals/{vendorReferral}/adjust', [VendorReferralController::class, 'adjust']);
        Route::apiResource('vendor-referrals', VendorReferralController::class);
        Route::apiResource('support-tickets', SupportTicketController::class)->only(['update', 'destroy']);
    });
});
