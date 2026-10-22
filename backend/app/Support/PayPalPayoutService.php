<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\BookingLedger;
use App\Models\Partner;
use App\Models\Payout;
use App\Models\WalletTransaction;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Sends the vendor's share of a customer-paid booking through the PayPal Payouts API.
 *
 * One payout row per booking (metadata.kind = paypal_vendor_payment). The vendor wallet is debited
 * when the payout is created and credited back if PayPal rejects it, so the wallet never double counts.
 */
class PayPalPayoutService
{
    private const KIND = 'paypal_vendor_payment';

    public function isConfigured(): bool
    {
        return filled(config('services.paypal.client_id')) && filled(config('services.paypal.secret'));
    }

    public function autoPayoutEnabled(): bool
    {
        return (bool) config('services.paypal.auto_payout');
    }

    /** Called after a job completes or a customer payment is confirmed. Never throws. */
    public function dispatchForBooking(Booking $booking): ?Payout
    {
        try {
            if (! $this->autoPayoutEnabled() || ! $this->isCustomerPaidOnline($booking)) {
                return null;
            }

            $existing = $this->findPayout($booking);
            if ($existing) {
                return $existing;
            }

            $partner = $booking->partner_id ? Partner::find($booking->partner_id) : null;
            $ledger = BookingLedger::where('booking_id', $booking->id)->first();
            $amount = round((float) ($ledger?->vendor_amount ?? 0), 2);
            if (! $partner || $amount <= 0) {
                return null;
            }

            $payout = Payout::create([
                'partner_id' => $partner->id,
                'partner_name' => $partner->name,
                'jobs' => 1,
                'earnings' => $amount,
                'commission' => round((float) ($ledger->commission ?? 0), 2),
                'pending' => $amount,
                'paid' => 0,
                'status' => 'Pending',
                'metadata' => [
                    'kind' => self::KIND,
                    'booking_id' => $booking->id,
                    'booking_no' => $booking->booking_no,
                    'requested_at' => now()->toDateTimeString(),
                    'paypal' => ['status' => 'PENDING'],
                ],
            ]);

            $reserve = app(WalletManager::class)->postVendorAdjustment(
                $partner,
                'Debit',
                'Withdrawal Request',
                $amount,
                "PayPal payout for {$booking->booking_no}.",
                ['payout_id' => $payout->id]
            );
            $payout->update(['metadata' => [...$payout->metadata, 'wallet_reserved_transaction_id' => $reserve->id]]);

            return $this->send($payout->fresh());
        } catch (\Throwable $e) {
            Log::error('PayPal vendor payout dispatch failed', ['booking_id' => $booking->id, 'error' => $e->getMessage()]);

            return null;
        }
    }

    /** Sends (or re-sends after a failure) a payout through PayPal and records the outcome. */
    public function send(Payout $payout): Payout
    {
        $partner = $payout->partner_id ? Partner::find($payout->partner_id) : null;
        $email = $this->receiverEmail($partner);
        $paypal = $payout->metadata['paypal'] ?? [];

        if (in_array($paypal['status'] ?? '', ['SUCCESS', 'PENDING_PAYPAL', 'UNCLAIMED'], true) && ! empty($paypal['batch_id'])) {
            return $payout;
        }
        if (! $this->isConfigured()) {
            return $this->record($payout, 'Pending', ['status' => 'NOT_CONFIGURED', 'error' => 'PayPal credentials are not configured. The payout stays pending until they are added and it is retried.']);
        }
        if (! $email) {
            return $this->fail($payout, 'Vendor has no PayPal / email address on file.', (int) ($paypal['attempts'] ?? 0) + 1);
        }

        try {
            $rate = (float) config('services.paypal.exchange_rate', 1) ?: 1.0;
            $value = number_format(round((float) $payout->earnings * $rate, 2), 2, '.', '');
            $attempt = (int) ($paypal['attempts'] ?? 0) + 1;
            $senderBatchId = "RH-PO-{$payout->id}-{$attempt}";

            $response = Http::timeout(30)
                ->withToken($this->accessToken())
                ->withHeaders(['PayPal-Request-Id' => $senderBatchId])
                ->post($this->baseUrl().'/v1/payments/payouts', [
                    'sender_batch_header' => [
                        'sender_batch_id' => $senderBatchId,
                        'email_subject' => 'You have a payment from Rehanshi',
                    ],
                    'items' => [[
                        'recipient_type' => 'EMAIL',
                        'receiver' => $email,
                        'sender_item_id' => "RH-PO-{$payout->id}",
                        'note' => 'Vendor payment for booking '.($payout->metadata['booking_no'] ?? ''),
                        'amount' => ['value' => $value, 'currency' => config('services.paypal.currency', 'USD')],
                    ]],
                ]);

            if (! $response->successful()) {
                return $this->fail($payout, $response->json('message') ?: $response->body(), $attempt);
            }

            return $this->record($payout, 'Processing', [
                'status' => 'PENDING_PAYPAL',
                'batch_id' => $response->json('batch_header.payout_batch_id'),
                'attempts' => $attempt,
                'sent_at' => now()->toDateTimeString(),
                'error' => null,
            ]);
        } catch (\Throwable $e) {
            return $this->fail($payout, $e->getMessage(), (int) ($paypal['attempts'] ?? 0) + 1);
        }
    }

    /** Pulls the latest state of a sent payout from PayPal (pending -> success / failed). */
    public function refresh(Payout $payout): Payout
    {
        $batchId = $payout->metadata['paypal']['batch_id'] ?? null;
        if (! $batchId || ! $this->isConfigured()) {
            return $payout;
        }

        try {
            $response = Http::timeout(30)->withToken($this->accessToken())->get($this->baseUrl()."/v1/payments/payouts/{$batchId}");
            if (! $response->successful()) {
                return $payout;
            }

            $item = $response->json('items.0') ?? [];
            $itemStatus = strtoupper((string) ($item['transaction_status'] ?? $response->json('batch_header.batch_status')));
            $details = [
                'transaction_id' => $item['transaction_id'] ?? null,
                'payout_item_id' => $item['payout_item_id'] ?? null,
                'item_status' => $itemStatus,
                'checked_at' => now()->toDateTimeString(),
            ];

            if ($itemStatus === 'SUCCESS') {
                return $this->markPaid($payout, $details);
            }
            if (in_array($itemStatus, ['FAILED', 'DENIED', 'BLOCKED', 'RETURNED', 'REFUNDED'], true)) {
                return $this->fail($payout, $item['errors']['message'] ?? "PayPal reported {$itemStatus}.", (int) ($payout->metadata['paypal']['attempts'] ?? 1), $details);
            }

            // PENDING / UNCLAIMED / ONHOLD stay in Processing until PayPal settles them.
            return $this->record($payout, 'Processing', [...$details, 'status' => $itemStatus === 'UNCLAIMED' ? 'UNCLAIMED' : 'PENDING_PAYPAL']);
        } catch (\Throwable $e) {
            Log::warning('PayPal payout refresh failed', ['payout_id' => $payout->id, 'error' => $e->getMessage()]);

            return $payout;
        }
    }

    /** Re-reserves the wallet amount before an admin retries a failed payout. */
    public function prepareRetry(Payout $payout): Payout
    {
        $metadata = $payout->metadata ?? [];
        if (empty($metadata['wallet_released'])) {
            return $payout;
        }

        $partner = $payout->partner_id ? Partner::find($payout->partner_id) : null;
        if ($partner) {
            $reserve = app(WalletManager::class)->postVendorAdjustment($partner, 'Debit', 'Withdrawal Request', round((float) $payout->earnings, 2), 'PayPal payout retry.', ['payout_id' => $payout->id]);
            $metadata['wallet_reserved_transaction_id'] = $reserve->id;
        }
        unset($metadata['wallet_released']);
        $payout->update(['pending' => $payout->earnings, 'metadata' => $metadata]);

        return $payout->fresh();
    }

    private function markPaid(Payout $payout, array $details): Payout
    {
        $payout = $this->record($payout, 'Paid', [...$details, 'status' => 'SUCCESS', 'paid_at' => now()->toDateTimeString(), 'error' => null]);
        $payout->update(['paid' => $payout->earnings, 'pending' => 0]);

        return $payout->fresh();
    }

    private function fail(Payout $payout, string $error, int $attempts, array $extra = []): Payout
    {
        $payout = $this->record($payout, 'Failed', [...$extra, 'status' => 'FAILED', 'error' => $error, 'attempts' => $attempts]);
        $this->releaseWalletReserve($payout);

        return $payout->fresh();
    }

    /** Failed payouts return the reserved amount to the vendor wallet exactly once. */
    private function releaseWalletReserve(Payout $payout): void
    {
        $metadata = $payout->metadata ?? [];
        if (empty($metadata['wallet_reserved_transaction_id']) || ! empty($metadata['wallet_released'])) {
            return;
        }

        $transaction = WalletTransaction::find($metadata['wallet_reserved_transaction_id']);
        $partner = $payout->partner_id ? Partner::find($payout->partner_id) : null;
        if ($transaction && $partner) {
            app(WalletManager::class)->postVendorAdjustment($partner, 'Credit', 'Withdrawal Reversal', round((float) $transaction->amount, 2), 'PayPal payout failed; amount returned to vendor wallet.', ['payout_id' => $payout->id]);
        }

        $payout->update(['pending' => 0, 'metadata' => [...$metadata, 'wallet_released' => true]]);
    }

    private function record(Payout $payout, string $status, array $paypal): Payout
    {
        $metadata = $payout->metadata ?? [];
        $metadata['paypal'] = [...($metadata['paypal'] ?? []), ...$paypal];
        $payout->update(['status' => $status, 'metadata' => $metadata]);

        return $payout->fresh();
    }

    private function findPayout(Booking $booking): ?Payout
    {
        return Payout::query()
            ->where('metadata->kind', self::KIND)
            ->where('metadata->booking_id', $booking->id)
            ->first();
    }

    private function isCustomerPaidOnline(Booking $booking): bool
    {
        return $booking->status === 'Completed'
            && strcasecmp((string) $booking->payment_status, 'Paid') === 0
            && ! in_array(strtolower((string) $booking->payment_method), ['cash', 'cod'], true);
    }

    private function receiverEmail(?Partner $partner): ?string
    {
        $email = data_get($partner?->metadata, 'paypal_email') ?: $partner?->email;

        return filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
    }

    private function accessToken(): string
    {
        $response = Http::timeout(20)
            ->asForm()
            ->withBasicAuth((string) config('services.paypal.client_id'), (string) config('services.paypal.secret'))
            ->post($this->baseUrl().'/v1/oauth2/token', ['grant_type' => 'client_credentials']);

        if (! $response->successful() || ! $response->json('access_token')) {
            throw new \RuntimeException('PayPal authentication failed: '.($response->json('error_description') ?: $response->status()));
        }

        return $response->json('access_token');
    }

    private function baseUrl(): string
    {
        return config('services.paypal.mode') === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
    }
}
