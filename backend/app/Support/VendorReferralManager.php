<?php

namespace App\Support;

use App\Models\AdminNotification;
use App\Models\Booking;
use App\Models\Partner;
use App\Models\Payout;
use App\Models\Setting;
use App\Models\VendorReferral;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Vendor-invites-vendor referrals. The referrer earns an admin-configured bonus (Rs. 50-100)
 * once the referred vendor completes their first successful booking.
 */
class VendorReferralManager
{
    public const MIN_BONUS = 50;
    public const MAX_BONUS = 100;

    public function enabled(): bool
    {
        return $this->setting('enabled', '1') === '1';
    }

    public function bonusAmount(): float
    {
        return (float) max(self::MIN_BONUS, min(self::MAX_BONUS, (float) $this->setting('bonus_amount', (string) self::MIN_BONUS)));
    }

    public function autoCredit(): bool
    {
        return $this->setting('auto_credit', '1') === '1';
    }

    public function codeFor(Partner $partner): string
    {
        if ($partner->referral_code) {
            return $partner->referral_code;
        }

        do {
            $code = 'KC'.strtoupper(base_convert((string) $partner->id, 10, 36)).strtoupper(Str::random(4));
            $code = preg_replace('/[^A-Z0-9]/', 'X', $code);
        } while (Partner::where('referral_code', $code)->exists());

        $partner->forceFill(['referral_code' => $code])->save();

        return $code;
    }

    /**
     * Validates a referral code before the new vendor is created. Hard misuse (unknown code, self-referral)
     * blocks registration; softer signals are returned as flags so the bonus needs admin approval.
     *
     * @return array{0: ?Partner, 1: array<int, string>}
     */
    public function resolveForRegistration(?string $code, array $data, Request $request): array
    {
        $code = strtoupper(trim((string) $code));
        if ($code === '' || ! $this->enabled()) {
            return [null, []];
        }

        $referrer = Partner::where('referral_code', $code)->first();
        if (! $referrer || in_array(strtolower((string) $referrer->status), ['deleted', 'inactive_deleted', 'blocked', 'suspended'], true)) {
            throw ValidationException::withMessages(['referral_code' => 'This referral code is not valid.']);
        }

        $phone = $this->last10($data['phone'] ?? '');
        $sameIdentity = ($phone !== '' && in_array($phone, [$this->last10($referrer->phone), $this->last10($referrer->alternate_phone)], true))
            || (! empty($data['email']) && strcasecmp(trim($data['email']), (string) $referrer->email) === 0)
            || (! empty($data['bank_account_number']) && trim($data['bank_account_number']) === trim((string) $referrer->bank_account_number));

        if ($sameIdentity) {
            throw ValidationException::withMessages(['referral_code' => 'You cannot use your own referral code.']);
        }

        $flags = [];
        $deviceId = $request->input('device_id');
        $referrerDevices = collect(data_get($referrer->metadata, 'devices', []))->pluck('device_id')->filter()->all();
        if ($deviceId && in_array($deviceId, $referrerDevices, true)) {
            $flags[] = 'Same device as referrer';
        }
        if (! empty($data['alternate_phone']) && $this->last10($data['alternate_phone']) === $this->last10($referrer->phone)) {
            $flags[] = 'Alternate phone matches referrer';
        }
        $recentFromIp = VendorReferral::where('referrer_partner_id', $referrer->id)
            ->where('metadata->ip', $request->ip())
            ->where('created_at', '>=', now()->subDay())
            ->count();
        if ($recentFromIp >= 2) {
            $flags[] = 'Multiple referrals from the same network in 24h';
        }

        return [$referrer, $flags];
    }

    public function recordRegistration(Partner $referred, Partner $referrer, array $flags, Request $request): VendorReferral
    {
        $referred->forceFill(['referred_by_partner_id' => $referrer->id])->save();

        return VendorReferral::firstOrCreate(
            ['referred_partner_id' => $referred->id],
            [
                'referrer_partner_id' => $referrer->id,
                'referral_code' => $referrer->referral_code,
                'referrer_name' => $referrer->name,
                'referred_name' => $referred->name,
                'referred_phone' => $referred->phone,
                'status' => $flags ? 'Flagged' : 'Registered',
                'bonus_amount' => 0,
                'metadata' => [
                    'ip' => $request->ip(),
                    'device_id' => $request->input('device_id'),
                    'fraud_flags' => $flags,
                    'history' => [['at' => now()->toISOString(), 'event' => 'Registered with referral code']],
                ],
            ],
        );
    }

    /** Called when a booking is completed: qualifies the referral on the referred vendor's first completed booking. */
    public function handleBookingCompleted(Booking $booking): void
    {
        if (! $booking->partner_id || $booking->status !== 'Completed') {
            return;
        }

        DB::transaction(function () use ($booking) {
            $referral = VendorReferral::where('referred_partner_id', $booking->partner_id)
                ->whereIn('status', ['Registered', 'Flagged'])
                ->whereNull('qualified_at')
                ->lockForUpdate()
                ->first();

            if (! $referral) {
                return;
            }

            $flagged = $referral->status === 'Flagged';
            $metadata = $referral->metadata ?? [];
            $metadata['first_booking_no'] = $booking->booking_no;
            $metadata['history'][] = ['at' => now()->toISOString(), 'event' => "First successful booking {$booking->booking_no}"];

            $referral->update([
                'status' => 'Pending Approval',
                'bonus_amount' => $this->bonusAmount(),
                'first_booking_id' => $booking->id,
                'qualified_at' => now(),
                'metadata' => $metadata,
            ]);

            if ($this->autoCredit() && ! $flagged) {
                $this->credit($referral->fresh(), null, 'Auto-credited after first successful booking');
            } else {
                AdminNotification::create([
                    'channel' => 'Referral',
                    'audience' => 'Super Admin',
                    'title' => 'Referral bonus awaiting approval',
                    'message' => "{$referral->referrer_name} referred {$referral->referred_name}, who completed {$booking->booking_no}."
                        .($flagged ? ' Flagged: '.implode(', ', $metadata['fraud_flags'] ?? []).'.' : ''),
                    'status' => 'Sent',
                    'sent_at' => now(),
                    'metadata' => ['referral_id' => $referral->id, 'partner_id' => $referral->referrer_partner_id, 'related_type' => 'VendorReferral'],
                ]);
            }
        });
    }

    public function credit(VendorReferral $referral, ?float $amount = null, string $note = 'Approved by admin'): VendorReferral
    {
        return DB::transaction(function () use ($referral, $amount, $note) {
            $referral = VendorReferral::lockForUpdate()->findOrFail($referral->id);
            if ($referral->status === 'Credited') {
                return $referral;
            }
            if (! $referral->qualified_at) {
                throw ValidationException::withMessages(['status' => 'The referred vendor has not completed a successful booking yet.']);
            }

            $amount = round($amount ?? ((float) $referral->bonus_amount ?: $this->bonusAmount()), 2);
            $referrer = Partner::findOrFail($referral->referrer_partner_id);
            $transaction = app(WalletManager::class)->postVendorAdjustment(
                $referrer,
                'Credit',
                'Referral Bonus',
                $amount,
                "Referral bonus for inviting {$referral->referred_name}.",
                ['referral_id' => $referral->id]
            );

            $referral->update([
                'status' => 'Credited',
                'bonus_amount' => $amount,
                'wallet_transaction_id' => $transaction->id,
                'credited_at' => now(),
                'metadata' => $this->withHistory($referral, "Rs. {$amount} credited to wallet. {$note}"),
            ]);

            return $referral->fresh();
        });
    }

    public function reject(VendorReferral $referral, string $reason): VendorReferral
    {
        return DB::transaction(function () use ($referral, $reason) {
            $referral = VendorReferral::lockForUpdate()->findOrFail($referral->id);
            if ($referral->status === 'Rejected') {
                return $referral;
            }

            if ($referral->status === 'Credited' && $referral->bonus_amount > 0) {
                app(WalletManager::class)->postVendorAdjustment(
                    Partner::findOrFail($referral->referrer_partner_id),
                    'Debit',
                    'Referral Bonus Reversal',
                    (float) $referral->bonus_amount,
                    "Referral bonus reversed: {$reason}",
                    ['referral_id' => $referral->id]
                );
            }

            $referral->update([
                'status' => 'Rejected',
                'metadata' => [...$this->withHistory($referral, "Rejected: {$reason}"), 'rejection_reason' => $reason],
            ]);

            return $referral->fresh();
        });
    }

    /** Changes the bonus amount; a credited bonus posts only the difference to the wallet. */
    public function adjust(VendorReferral $referral, float $amount, ?string $note = null): VendorReferral
    {
        return DB::transaction(function () use ($referral, $amount, $note) {
            $referral = VendorReferral::lockForUpdate()->findOrFail($referral->id);
            $amount = round($amount, 2);
            $difference = round($amount - (float) $referral->bonus_amount, 2);

            if ($referral->status === 'Credited' && $difference != 0.0) {
                app(WalletManager::class)->postVendorAdjustment(
                    Partner::findOrFail($referral->referrer_partner_id),
                    $difference > 0 ? 'Credit' : 'Debit',
                    'Referral Bonus Adjustment',
                    abs($difference),
                    $note ?: 'Referral bonus adjusted by admin.',
                    ['referral_id' => $referral->id]
                );
            }

            $referral->update([
                'bonus_amount' => $amount,
                'metadata' => $this->withHistory($referral, "Bonus adjusted to Rs. {$amount}".($note ? ": {$note}" : '')),
            ]);

            return $referral->fresh();
        });
    }

    public function minRedeemAmount(): float
    {
        return max(1.0, (float) $this->setting('min_redeem_amount', '50'));
    }

    /**
     * Redeemable referral balance: credited bonuses minus referral redemptions that are not rejected/failed,
     * capped by the wallet balance (the bonus may already have been withdrawn through a normal withdrawal).
     */
    public function redeemState(Partner $partner): array
    {
        $credited = (float) VendorReferral::where('referrer_partner_id', $partner->id)->where('status', 'Credited')->sum('bonus_amount');
        $redemptions = Payout::where('partner_id', $partner->id)->where('metadata->kind', 'referral_redeem')->get();
        $active = $redemptions->whereNotIn('status', ['Rejected', 'Failed']);
        $walletBalance = (float) app(WalletManager::class)->rebuildVendorWallet($partner)->vendor_payable;
        $available = round(max(0, min($credited - (float) $active->sum('earnings'), $walletBalance)), 2);

        return [
            'available' => $available,
            'min_amount' => $this->minRedeemAmount(),
            'can_redeem' => $available >= $this->minRedeemAmount(),
            'redeemed' => round((float) $active->where('status', 'Paid')->sum('earnings'), 2),
            'pending' => round((float) $active->whereNotIn('status', ['Paid'])->sum('earnings'), 2),
            'requests' => $redemptions->sortByDesc('id')->take(20)->map(fn (Payout $payout) => [
                'id' => $payout->id,
                'amount' => (float) $payout->earnings,
                'status' => $payout->status,
                'source' => data_get($payout->metadata, 'source'),
                'requested_at' => data_get($payout->metadata, 'requested_at'),
                'paid_at' => data_get($payout->metadata, 'paid_at'),
            ])->values()->all(),
        ];
    }

    /** Creates a withdrawal request for referral earnings; admin pays it from Payouts like any withdrawal. */
    public function redeem(Partner $partner, ?float $amount, string $source): Payout
    {
        return DB::transaction(function () use ($partner, $amount, $source) {
            // Serialise redeem requests per vendor so two taps / two devices cannot redeem the same balance.
            $partner = Partner::whereKey($partner->id)->lockForUpdate()->firstOrFail();
            $state = $this->redeemState($partner);
            $amount = round($amount ?? $state['available'], 2);

            if ($amount < $state['min_amount']) {
                throw ValidationException::withMessages(['amount' => "Minimum redeem amount is Rs. {$state['min_amount']}."]);
            }
            if ($amount > $state['available']) {
                throw ValidationException::withMessages(['amount' => "You can redeem up to Rs. {$state['available']}."]);
            }

            $payout = Payout::create([
                'partner_id' => $partner->id,
                'partner_name' => $partner->name,
                'jobs' => 0,
                'earnings' => $amount,
                'commission' => 0,
                'pending' => $amount,
                'paid' => 0,
                'status' => 'Pending',
                'metadata' => [
                    'kind' => 'referral_redeem',
                    'source' => $source,
                    'requested_at' => now()->toDateTimeString(),
                    'wallet_reserved' => true,
                ],
            ]);

            $transaction = app(WalletManager::class)->postVendorAdjustment(
                $partner,
                'Debit',
                'Withdrawal Request',
                $amount,
                'Referral bonus redeem request reserved for admin approval.',
                ['payout_id' => $payout->id, 'kind' => 'referral_redeem']
            );
            $payout->update(['metadata' => [...$payout->metadata, 'wallet_reserved_transaction_id' => $transaction->id]]);

            AdminNotification::create([
                'channel' => 'Referral',
                'audience' => 'Super Admin',
                'title' => 'Referral bonus redeem request',
                'message' => "{$partner->name} requested Rs. {$amount} from referral earnings ({$source}).",
                'status' => 'Sent',
                'sent_at' => now(),
                'metadata' => ['payout_id' => $payout->id, 'partner_id' => $partner->id, 'related_type' => 'Payout'],
            ]);

            return $payout->fresh();
        });
    }

    public function summaryFor(Partner $partner): array
    {
        $referrals = VendorReferral::with('referred:id,kyc_status,status')
            ->where('referrer_partner_id', $partner->id)
            ->latest('id')
            ->get();

        return [
            'enabled' => $this->enabled(),
            'referral_code' => $this->codeFor($partner),
            'bonus_amount' => $this->bonusAmount(),
            'stats' => [
                'total_referrals' => $referrals->count(),
                'successful_registrations' => $referrals->filter(fn ($item) => $item->referred?->kyc_status === 'Approved')->count(),
                'qualified' => $referrals->whereNotNull('qualified_at')->count(),
                'pending_bonus' => round((float) $referrals->where('status', 'Pending Approval')->sum('bonus_amount'), 2),
                'credited_amount' => round((float) $referrals->where('status', 'Credited')->sum('bonus_amount'), 2),
            ],
            'redeem' => $this->redeemState($partner),
            'history' => $referrals->map(fn (VendorReferral $item) => [
                'id' => $item->id,
                'referred_name' => $item->referred_name,
                'registered_at' => $item->created_at?->toISOString(),
                'kyc_status' => $item->referred?->kyc_status ?? 'Pending',
                // Vendors see "Registered" for flagged rows; the flag is for admin review only.
                'status' => $item->status === 'Flagged' ? 'Registered' : $item->status,
                'bonus_amount' => $item->bonus_amount,
                'first_booking_no' => $item->first_booking_no,
                'credited_at' => $item->credited_at?->toISOString(),
            ])->values()->all(),
        ];
    }

    private function withHistory(VendorReferral $referral, string $event): array
    {
        $metadata = $referral->metadata ?? [];
        $metadata['history'][] = ['at' => now()->toISOString(), 'event' => $event];

        return $metadata;
    }

    private function last10(?string $phone): string
    {
        $digits = preg_replace('/\D+/', '', (string) $phone);

        return strlen($digits) >= 10 ? substr($digits, -10) : $digits;
    }

    private function setting(string $key, string $default): string
    {
        return (string) (Setting::where('group', 'vendor_referral')->where('key', $key)->value('value') ?? $default);
    }
}
