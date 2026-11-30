<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'sms' => [
        'url' => env('SMS_API_URL', 'http://sms.clicksms.co.in/api/mt/SendSMS'),
        'key' => env('SMS_API_KEY'),
        'user' => env('SMS_USER'),
        'password' => env('SMS_PASSWORD'),
        'sender' => env('SMS_SENDER_ID', 'REHTCH'),
        'dlt_template_id' => env('SMS_DLT_TEMPLATE_ID'),
        'telemarketer_id' => env('SMS_TELEMARKETER_ID'),
        'peid' => env('SMS_PEID'),
        'route' => env('SMS_ROUTE', '06'),
    ],

    'paypal' => [
        'client_id' => env('PAYPAL_CLIENT_ID'),
        'secret' => env('PAYPAL_SECRET'),
        'mode' => env('PAYPAL_MODE', 'sandbox'),
        'currency' => env('PAYPAL_CURRENCY', 'USD'),
        'exchange_rate' => env('PAYPAL_EXCHANGE_RATE', 1),
        'auto_payout' => env('PAYPAL_AUTO_PAYOUT', false),
    ],

    // Website AI chatbot. Free-text questions are answered by Claude when a key is set (and the
    // anthropic-ai/sdk package is installed); otherwise the bot falls back to built-in replies.
    'anthropic' => [
        'key' => env('ANTHROPIC_API_KEY'),
        'chat_model' => env('ANTHROPIC_CHAT_MODEL', 'claude-opus-5-5'),
        'chat_enabled' => env('CHATBOT_AI_ENABLED', true),
    ],

    'fcm' => [
        'server_key' => env('FCM_SERVER_KEY'),
        'credentials_path' => env('FCM_CREDENTIALS_PATH', storage_path('app/firebase-credentials.json')),
        // Set to the notification channel id the vendor app created for new-job alerts (e.g. order_alerts). Leave empty to use the app's default channel.
        'order_alert_channel' => env('FCM_ORDER_ALERT_CHANNEL'),
    ],

];
