<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Models\PaymentIntent;
use App\Support\RazorpayGateway;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class PaymentVerificationController extends Controller
{
    public function __construct(private RazorpayGateway $razorpay)
    {
    }

    /**
     * POST /api/v1/payments/razorpay/order
     *
     * Website checkout calls this BEFORE opening Razorpay. The full booking payload is
     * validated and stored as a payment intent, and a Razorpay order is created for the
     * exact amount. If the customer's phone dies after paying, the webhook still finds
     * this intent by order id and creates the booking.
     */
    public function createRazorpayOrder(Request $request, BookingController $bookings): JsonResponse
    {
        if (! $this->razorpay->isConfigured()) {
            return response()->json(['message' => 'Razorpay is not configured on the server.'], 503);
        }

        $payload = $bookings->validatedCheckoutPayload($request);
        $payload['payment_method'] = 'razorpay';
        $payload['payment_status'] = 'Pending';

        $amount = round((float) ($payload['amount'] ?? 0), 2);
        $amountPaise = (int) round($amount * 100);
        if ($amountPaise < 100) {
            return response()->json(['message' => 'Online payment amount must be at least ₹1.'], 422);
        }

        $customerId = data_get($payload, 'metadata.customer_id');
        $receipt = 'chk_'.now()->format('ymdHis').'_'.random_int(1000, 9999);

        try {
            $order = $this->razorpay->createOrder($amountPaise, $receipt, array_filter([
                'source' => 'website_checkout',
                'receipt' => $receipt,
                'customer_id' => $customerId ? (string) $customerId : null,
                'customer_phone' => $payload['customer_phone'] ?? null,
            ]));
        } catch (ConnectionException) {
            return response()->json(['message' => 'Could not reach Razorpay. Please retry.'], 502);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        $intent = PaymentIntent::create([
            'gateway' => 'razorpay',
            'gateway_order_id' => $order['id'],
            'amount' => $amount,
            'status' => 'Created',
            'customer_id' => is_numeric($customerId) ? (int) $customerId : null,
            'payload' => $payload,
            'metadata' => ['receipt' => $receipt],
        ]);

        return response()->json([
            'intent_id' => $intent->id,
            'order_id' => $order['id'],
            'amount' => $amountPaise,
            'currency' => 'INR',
            'key' => $this->razorpay->keyId(),
        ], 201);
    }

    /**
     * POST /api/v1/payments/razorpay/complete
     *
     * Browser callback after Razorpay checkout succeeds for an order made by
     * createRazorpayOrder. Returns the booking (created now, or already by the webhook).
     */
    public function completeRazorpayOrder(Request $request, BookingController $bookings): JsonResponse
    {
        $data = $request->validate([
            'razorpay_order_id' => ['required', 'string', 'max:100'],
            'razorpay_payment_id' => ['required', 'string', 'max:100'],
            'razorpay_signature' => ['required', 'string', 'max:255'],
        ]);

        if (! $this->razorpay->validCheckoutSignature($data['razorpay_order_id'], $data['razorpay_payment_id'], $data['razorpay_signature'])) {
            return response()->json(['verified' => false, 'message' => 'Invalid payment signature.'], 422);
        }

        $intent = PaymentIntent::where('gateway_order_id', $data['razorpay_order_id'])->first();
        if (! $intent) {
            return response()->json(['verified' => false, 'message' => 'Checkout session not found.'], 404);
        }

        if (! $intent->booking_id) {
            try {
                $rzp = $this->razorpay->fetchPayment($data['razorpay_payment_id']);
                if (! $rzp) {
                    return response()->json(['verified' => false, 'message' => 'Payment not found at Razorpay.'], 422);
                }
                $this->razorpay->fulfilIntent($intent, $this->razorpay->ensureCaptured($rzp));
            } catch (ConnectionException) {
                return response()->json([
                    'verified' => false,
                    'pending' => true,
                    'message' => 'Payment received. Your booking will be confirmed shortly.',
                ], 202);
            } catch (RuntimeException $e) {
                return response()->json(['verified' => false, 'message' => $e->getMessage()], 422);
            }
            $intent->refresh();
        }

        if (! $intent->booking_id) {
            return response()->json([
                'verified' => false,
                'pending' => true,
                'message' => 'Payment received. Your booking will be confirmed shortly.',
            ], 202);
        }

        return response()->json([
            'verified' => true,
            'message' => 'Payment verified and booking placed.',
            'booking' => $bookings->presentCheckoutBooking($intent->booking),
        ]);
    }

    /**
     * POST /api/v1/payments/razorpay/webhook
     *
     * Razorpay server-to-server callback. Signed with the webhook secret configured in
     * the Razorpay dashboard (Settings → Payment methods → Razorpay → Webhook secret).
     * Handles website checkout intents and app bookings that pass booking_id/booking_no
     * in the order or payment notes.
     */
    public function razorpayWebhook(Request $request): JsonResponse
    {
        $raw = $request->getContent();
        if (! $this->razorpay->validWebhookSignature($raw, $request->header('X-Razorpay-Signature'))) {
            Log::warning('Razorpay webhook rejected: invalid signature');

            return response()->json(['message' => 'Invalid signature.'], 400);
        }

        $event = (string) $request->input('event');
        $rzp = $request->input('payload.payment.entity');
        $order = $request->input('payload.order.entity') ?? [];

        if (! is_array($rzp) || empty($rzp['id'])) {
            return response()->json(['status' => 'ignored', 'event' => $event]);
        }

        $orderId = $rzp['order_id'] ?? ($order['id'] ?? null);
        $intent = $orderId ? PaymentIntent::where('gateway_order_id', $orderId)->first() : null;

        if ($event === 'payment.failed') {
            if ($intent && ! $intent->booking_id) {
                $intent->update(['metadata' => [
                    ...($intent->metadata ?? []),
                    'last_failure' => [
                        'payment_id' => $rzp['id'],
                        'reason' => $rzp['error_description'] ?? $rzp['error_reason'] ?? null,
                        'at' => now()->toISOString(),
                    ],
                ]]);
            }

            return response()->json(['status' => 'recorded', 'event' => $event]);
        }

        if (! in_array($event, ['payment.captured', 'payment.authorized', 'order.paid'], true)) {
            return response()->json(['status' => 'ignored', 'event' => $event]);
        }

        try {
            $rzp = $this->razorpay->ensureCaptured($rzp);

            if ($intent) {
                $booking = $this->razorpay->fulfilIntent($intent, $rzp);

                return response()->json(['status' => $booking ? 'booked' : 'processing', 'booking_id' => $booking?->id]);
            }

            $notes = array_merge(
                is_array($order['notes'] ?? null) ? $order['notes'] : [],
                is_array($rzp['notes'] ?? null) ? $rzp['notes'] : []
            );
            $booking = ! empty($notes['booking_id'])
                ? Booking::find($notes['booking_id'])
                : (! empty($notes['booking_no']) ? Booking::where('booking_no', $notes['booking_no'])->first() : null);

            if (! $booking) {
                Log::info('Razorpay webhook: no checkout intent or booking for payment', ['payment_id' => $rzp['id'], 'order_id' => $orderId]);

                return response()->json(['status' => 'unmatched']);
            }

            $this->razorpay->markBookingPaid($booking, $rzp, $orderId);

            return response()->json(['status' => 'paid', 'booking_id' => $booking->id]);
        } catch (RuntimeException $e) {
            // Permanent mismatch (amount/order/status) — acknowledge so Razorpay stops retrying.
            Log::warning('Razorpay webhook not applied: '.$e->getMessage(), ['payment_id' => $rzp['id'], 'order_id' => $orderId]);

            return response()->json(['status' => 'rejected', 'message' => $e->getMessage()]);
        } catch (\Throwable $e) {
            // Transient failure — non-2xx makes Razorpay retry the webhook later.
            Log::error('Razorpay webhook failed: '.$e->getMessage(), ['payment_id' => $rzp['id'], 'order_id' => $orderId]);

            return response()->json(['message' => 'Temporary failure.'], 500);
        }
    }

    /**
     * POST /api/v1/payments/razorpay/verify
     *
     * Customer app calls this right after Razorpay checkout succeeds. The payment is
     * re-fetched from Razorpay with the server-side secret (never trusting the client),
     * matched against the booking amount, and then the booking is marked Paid.
     */
    public function verifyRazorpay(Request $request): JsonResponse
    {
        $data = $request->validate([
            'booking_id' => ['required_without:booking_no', 'nullable', 'integer'],
            'booking_no' => ['required_without:booking_id', 'nullable', 'string', 'max:100'],
            'razorpay_payment_id' => ['required', 'string', 'max:100'],
            'razorpay_order_id' => ['nullable', 'string', 'max:100'],
            'razorpay_signature' => ['nullable', 'string', 'max:255'],
        ]);

        if (! $this->razorpay->isConfigured()) {
            return response()->json(['verified' => false, 'message' => 'Razorpay is not configured on the server.'], 503);
        }

        $booking = ! empty($data['booking_id'])
            ? Booking::find($data['booking_id'])
            : Booking::where('booking_no', $data['booking_no'])->first();
        if (! $booking) {
            return response()->json(['verified' => false, 'message' => 'Booking not found.'], 404);
        }

        $paymentId = $data['razorpay_payment_id'];

        // Idempotent: same payment already recorded (by this endpoint or the webhook).
        if ($booking->payment_status === 'Paid' && data_get($booking->metadata, 'payment.receipt.id') === $paymentId) {
            return response()->json($this->response($booking, Payment::where('booking_id', $booking->id)->first(), true, 'Payment already verified.'));
        }
        $existing = Payment::where('payment_no', $paymentId)->first();
        if ($existing && (int) $existing->booking_id !== (int) $booking->id) {
            return response()->json(['verified' => false, 'message' => 'This payment is already used for another booking.'], 409);
        }

        // If the app used a Razorpay order, the signature must match.
        if (! empty($data['razorpay_order_id']) || ! empty($data['razorpay_signature'])) {
            if (! $this->razorpay->validCheckoutSignature((string) ($data['razorpay_order_id'] ?? ''), $paymentId, $data['razorpay_signature'] ?? null)) {
                return response()->json(['verified' => false, 'message' => 'Invalid payment signature.'], 422);
            }
        }

        try {
            $rzp = $this->razorpay->fetchPayment($paymentId);
            if (! $rzp) {
                return response()->json(['verified' => false, 'message' => 'Payment not found at Razorpay.'], 422);
            }
            $rzp = $this->razorpay->ensureCaptured($rzp);
            $this->razorpay->markBookingPaid($booking, $rzp, $data['razorpay_order_id'] ?? null);
        } catch (ConnectionException) {
            return response()->json(['verified' => false, 'message' => 'Could not reach Razorpay. Please retry.'], 502);
        } catch (RuntimeException $e) {
            return response()->json(['verified' => false, 'status' => $rzp['status'] ?? 'unknown', 'message' => $e->getMessage()], 422);
        }

        $booking = $booking->fresh();

        return response()->json($this->response($booking, Payment::where('booking_id', $booking->id)->first(), true, 'Payment verified successfully.'));
    }

    private function response(Booking $booking, ?Payment $payment, bool $verified, string $message): array
    {
        return [
            'verified' => $verified,
            'message' => $message,
            'payment' => [
                'payment_id' => data_get($payment?->metadata, 'razorpay_payment_id') ?? $payment?->payment_no,
                'amount' => $payment?->amount ?? $booking->amount,
                'status' => $payment?->status ?? $booking->payment_status,
                'paid_at' => $payment?->paid_at,
            ],
            'booking' => [
                'id' => $booking->id,
                'booking_no' => $booking->booking_no,
                'status' => $booking->status,
                'payment_status' => $booking->payment_status,
                'payment_method' => $booking->payment_method,
            ],
        ];
    }
}
