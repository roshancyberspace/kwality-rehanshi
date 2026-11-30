<?php

namespace App\Support;

use App\Http\Controllers\Api\BookingController;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\PaymentIntent;
use App\Models\Setting;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Shared Razorpay logic for the browser callback, the mobile-app verify endpoint and
 * the server-to-server webhook. Every path is idempotent so whichever one arrives
 * first creates/marks the booking and the others become no-ops.
 */
class RazorpayGateway
{
    private const API = 'https://api.razorpay.com/v1';

    public function config(): array
    {
        return Setting::where('group', 'payment_methods')->where('key', 'razorpay')->first()?->metadata ?? [];
    }

    public function keyId(): ?string
    {
        return $this->config()['public_key'] ?? null;
    }

    public function keySecret(): ?string
    {
        return $this->config()['secret_key'] ?? null;
    }

    public function webhookSecret(): ?string
    {
        return ($this->config()['webhook_secret'] ?? null) ?: env('RAZORPAY_WEBHOOK_SECRET');
    }

    public function isConfigured(): bool
    {
        return (bool) ($this->keyId() && $this->keySecret());
    }

    public function validWebhookSignature(string $rawBody, ?string $signature): bool
    {
        $secret = $this->webhookSecret();
        if (! $secret || ! $signature) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $rawBody, $secret), $signature);
    }

    public function validCheckoutSignature(string $orderId, string $paymentId, ?string $signature): bool
    {
        $secret = $this->keySecret();
        if (! $secret || ! $signature) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $orderId.'|'.$paymentId, $secret), $signature);
    }

    /**
     * @throws ConnectionException|RuntimeException
     */
    public function createOrder(int $amountPaise, string $receipt, array $notes): array
    {
        $response = Http::withBasicAuth($this->keyId(), $this->keySecret())->timeout(15)
            ->post(self::API.'/orders', [
                'amount' => $amountPaise,
                'currency' => 'INR',
                'receipt' => substr($receipt, 0, 40),
                'payment_capture' => 1,
                'notes' => $notes,
            ]);

        if (! $response->successful()) {
            Log::warning('Razorpay order create failed', ['status' => $response->status(), 'body' => $response->json()]);
            throw new RuntimeException($response->json('error.description') ?: 'Could not create Razorpay order.');
        }

        return $response->json();
    }

    /**
     * @throws ConnectionException
     */
    public function fetchPayment(string $paymentId): ?array
    {
        $response = Http::withBasicAuth($this->keyId(), $this->keySecret())->timeout(15)
            ->get(self::API."/payments/{$paymentId}");

        return $response->successful() ? $response->json() : null;
    }

    /**
     * Captures an authorized-only payment so the money actually settles.
     * Returns the (possibly updated) payment entity.
     */
    public function ensureCaptured(array $rzp): array
    {
        if (($rzp['status'] ?? '') !== 'authorized') {
            return $rzp;
        }

        $capture = Http::withBasicAuth($this->keyId(), $this->keySecret())->timeout(15)->asForm()
            ->post(self::API."/payments/{$rzp['id']}/capture", [
                'amount' => $rzp['amount'],
                'currency' => $rzp['currency'] ?? 'INR',
            ]);

        if ($capture->successful()) {
            return $capture->json();
        }

        // Already captured by Razorpay auto-capture in the meantime.
        $fresh = $this->fetchPayment($rzp['id']);

        return $fresh ?: $rzp;
    }

    /**
     * Turns a paid checkout intent into a real booking. Safe to call concurrently from
     * the browser callback and the webhook: only one caller claims the intent.
     */
    public function fulfilIntent(PaymentIntent $intent, array $rzp): ?Booking
    {
        if ($intent->booking_id) {
            return $intent->booking;
        }

        $paymentId = (string) ($rzp['id'] ?? '');
        $this->assertPaymentMatches($rzp, $intent->gateway_order_id, (float) $intent->amount);

        // Atomic claim. A "Processing" intent older than 2 minutes is treated as a crashed
        // attempt and may be claimed again.
        $claimed = PaymentIntent::whereKey($intent->id)
            ->whereNull('booking_id')
            ->where(function ($query) {
                $query->whereIn('status', ['Created', 'Failed'])
                    ->orWhere(fn ($q) => $q->where('status', 'Processing')->where('updated_at', '<', now()->subMinutes(2)));
            })
            ->update(['status' => 'Processing', 'gateway_payment_id' => $paymentId, 'updated_at' => now()]);

        if (! $claimed) {
            // Another request is creating the booking right now; wait briefly for it.
            for ($i = 0; $i < 16; $i++) {
                $intent->refresh();
                if ($intent->booking_id) {
                    return $intent->booking;
                }
                usleep(500_000);
            }

            return null;
        }

        $payload = $intent->payload;
        $receipt = [
            'id' => $paymentId,
            'method' => 'razorpay',
            'order_id' => $intent->gateway_order_id,
            'gateway_method' => $rzp['method'] ?? null,
            'status' => 'paid',
        ];
        $payload['payment_method'] = 'razorpay';
        $payload['payment_status'] = 'Paid';
        $payload['metadata']['payment'] = array_merge(
            is_array($payload['metadata']['payment'] ?? null) ? $payload['metadata']['payment'] : [],
            [
                'method' => 'razorpay',
                'status' => 'paid_before_booking',
                'receipt' => $receipt,
                'verified_at' => now()->toISOString(),
            ]
        );
        $payload['timeline'] = array_values(array_unique([...($payload['timeline'] ?? []), 'Payment successful before booking']));

        try {
            // Cart and amount were validated when the order was created and the captured
            // amount is checked above, so a coupon expiring meanwhile must not block a paid booking.
            $booking = app(BookingController::class)->placeCheckoutBooking($payload, false);
        } catch (\Throwable $e) {
            $intent->update([
                'status' => 'Created',
                'metadata' => [...($intent->metadata ?? []), 'last_error' => $e->getMessage(), 'last_error_at' => now()->toISOString()],
            ]);
            throw $e;
        }

        $intent->update([
            'status' => 'Paid',
            'booking_id' => $booking->id,
            'metadata' => [...($intent->metadata ?? []), 'paid_at' => now()->toISOString()],
        ]);

        $this->tagPaymentRecord($booking, $rzp, $intent->gateway_order_id);

        return $booking->fresh();
    }

    /**
     * Marks an already-created booking as paid (mobile app flow, where the booking exists
     * before the payment). Returns null when this payment was already recorded.
     */
    public function markBookingPaid(Booking $booking, array $rzp, ?string $orderId = null): ?Payment
    {
        $paymentId = (string) ($rzp['id'] ?? '');
        $this->assertPaymentMatches($rzp, $orderId, (float) $booking->amount);

        $payment = DB::transaction(function () use ($booking, $paymentId, $rzp, $orderId) {
            $booking = Booking::whereKey($booking->id)->lockForUpdate()->first();

            if ($booking->payment_status === 'Paid' && data_get($booking->metadata, 'payment.receipt.id') === $paymentId) {
                return null;
            }

            $metadata = $booking->metadata ?? [];
            $metadata['payment'] = array_merge(is_array($metadata['payment'] ?? null) ? $metadata['payment'] : [], [
                'method' => 'razorpay',
                'status' => 'paid_before_booking',
                'receipt' => ['id' => $paymentId, 'method' => 'razorpay', 'status' => 'paid', 'order_id' => $orderId ?? ($rzp['order_id'] ?? null)],
                'verified_at' => now()->toISOString(),
            ]);

            $booking->update([
                'payment_method' => 'razorpay',
                'payment_status' => 'Paid',
                'metadata' => $metadata,
                'timeline' => array_values(array_unique([...($booking->timeline ?? []), 'Payment successful'])),
            ]);

            app(WalletManager::class)->syncBooking($booking->fresh());

            return $this->tagPaymentRecord($booking->fresh(), $rzp, $orderId);
        });

        if ($payment) {
            app(BookingCustomerMailer::class)->sendPaymentReceiptForPayment($payment->fresh());
        }

        return $payment;
    }

    /**
     * Captured, INR and exact amount; throws RuntimeException otherwise.
     */
    public function assertPaymentMatches(array $rzp, ?string $orderId, float $expectedRupees): void
    {
        if (($rzp['status'] ?? '') !== 'captured') {
            throw new RuntimeException('Payment is not captured yet (status: '.($rzp['status'] ?? 'unknown').').');
        }
        if ($orderId && ($rzp['order_id'] ?? null) !== $orderId) {
            throw new RuntimeException('Payment does not belong to this order.');
        }
        if (($rzp['currency'] ?? 'INR') !== 'INR' || (int) ($rzp['amount'] ?? 0) !== (int) round($expectedRupees * 100)) {
            throw new RuntimeException('Paid amount does not match the booking amount.');
        }
    }

    /**
     * WalletManager keeps one Payment row per booking; attach the Razorpay ids to it.
     */
    private function tagPaymentRecord(Booking $booking, array $rzp, ?string $orderId): Payment
    {
        $payment = Payment::firstOrNew(['booking_id' => $booking->id]);
        $payment->fill([
            'payment_no' => $payment->payment_no ?: (string) $rzp['id'],
            'customer_name' => $booking->customer_name ?: 'Customer',
            'amount' => $booking->amount,
            'method' => $payment->method ?: 'razorpay',
            'status' => 'Paid',
            'paid_at' => $payment->paid_at ?: now(),
            'metadata' => [
                ...($payment->metadata ?? []),
                'booking_no' => $booking->booking_no,
                'razorpay_payment_id' => $rzp['id'] ?? null,
                'razorpay_order_id' => $orderId ?? ($rzp['order_id'] ?? null),
                'gateway_method' => $rzp['method'] ?? null,
                'verified_at' => now()->toISOString(),
            ],
        ])->save();

        return $payment;
    }
}
