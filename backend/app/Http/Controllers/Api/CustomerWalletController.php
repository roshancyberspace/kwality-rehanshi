<?php

namespace App\Http\Controllers\Api;

use App\Models\CustomerProfile;
use App\Models\CustomerWallet;
use App\Support\WalletManager;
use Illuminate\Http\Request;

class CustomerWalletController extends CrudController
{
    protected string $model = CustomerWallet::class;

    protected string $searchColumn = 'customer_name';

    protected array $rules = [
        'customer_profile_id' => ['nullable', 'exists:customer_profiles,id'],
        'customer_name' => ['nullable', 'string', 'max:255'],
        'balance' => ['nullable', 'numeric'],
        'total_credit' => ['nullable', 'numeric'],
        'total_debit' => ['nullable', 'numeric'],
        'status' => ['nullable', 'string', 'max:50'],
        'metadata' => ['nullable', 'array'],
    ];

    public function store(Request $request)
    {
        if (!$request->filled('customer_name') && $request->filled('customer_profile_id')) {
            $customer = CustomerProfile::find($request->integer('customer_profile_id'));
            if ($customer) {
                $request->merge(['customer_name' => $customer->name]);
            }
        }
        $response = parent::store($request);
        $wallet = CustomerWallet::find($response->getData()->id ?? null);
        if ($wallet) {
            app(WalletManager::class)->recordCustomerBalanceAdjustment($wallet, 0);
        }

        return $response;
    }

    public function update(Request $request, int|string $id)
    {
        if (!$request->filled('customer_name') && $request->filled('customer_profile_id')) {
            $customer = CustomerProfile::find($request->integer('customer_profile_id'));
            if ($customer) {
                $request->merge(['customer_name' => $customer->name]);
            }
        }
        $current = CustomerWallet::query()->find($id);
        if ($current?->customer_profile_id) {
            app(WalletManager::class)->reconcileCustomerOpeningBalance($current->customer_profile_id);
        }
        $previousBalance = (float) ($current?->balance ?? 0);
        $response = parent::update($request, $id);
        $wallet = CustomerWallet::find($id);
        if ($wallet && $request->has('balance')) {
            app(WalletManager::class)->recordCustomerBalanceAdjustment($wallet, $previousBalance);
            $response->setData($wallet->fresh());
        }

        return $response;
    }
}
