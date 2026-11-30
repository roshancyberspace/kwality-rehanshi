<?php

namespace App\Http\Controllers\Api;

use App\Models\VendorReferral;
use App\Support\VendorReferralManager;
use Illuminate\Http\Request;

class VendorReferralController extends CrudController
{
    protected string $model = VendorReferral::class;
    protected string $searchColumn = 'referral_code';
    protected array $rules = [
        'status' => ['nullable', 'string', 'max:30'],
        'metadata' => ['nullable', 'array'],
    ];

    protected function getSearchableColumns(): array
    {
        return ['referral_code', 'referrer_name', 'referred_name', 'referred_phone', 'status'];
    }

    /** Referrals are created only through vendor registration. */
    public function store(Request $request)
    {
        abort(405, 'Referrals are created when a vendor registers with a referral code.');
    }

    /** Status and amount changes go through approve / reject / adjust so the wallet stays in sync. */
    public function update(Request $request, int|string $id)
    {
        abort(405, 'Use approve, reject or adjust to change a referral.');
    }

    public function destroy(int|string $id)
    {
        abort(405, 'Reject the referral instead of deleting it.');
    }

    public function approve(Request $request, VendorReferral $vendorReferral)
    {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0', 'max:100000'],
        ]);

        return response()->json(app(VendorReferralManager::class)->credit($vendorReferral, isset($data['amount']) ? (float) $data['amount'] : null));
    }

    public function reject(Request $request, VendorReferral $vendorReferral)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return response()->json(app(VendorReferralManager::class)->reject($vendorReferral, $data['reason']));
    }

    public function adjust(Request $request, VendorReferral $vendorReferral)
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'min:0', 'max:100000'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        return response()->json(app(VendorReferralManager::class)->adjust($vendorReferral, (float) $data['amount'], $data['note'] ?? null));
    }

    /** Vendor (web panel or mobile app): withdraw credited referral earnings. */
    public function redeem(Request $request)
    {
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:1', 'max:100000'],
            'source' => ['nullable', 'in:web,app'],
        ]);

        $manager = app(VendorReferralManager::class);
        $payout = $manager->redeem($request->user(), isset($data['amount']) ? (float) $data['amount'] : null, $data['source'] ?? 'app');

        return response()->json([
            'message' => 'Redeem request sent. The amount will be paid to your active bank account after admin approval.',
            'payout' => $payout,
            'redeem' => $manager->redeemState($request->user()->fresh()),
        ], 201);
    }

    /** Vendor panel: own referral code, stats and history. */
    public function mine(Request $request)
    {
        return response()->json(app(VendorReferralManager::class)->summaryFor($request->user()));
    }
}
