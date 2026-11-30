<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Payout extends Model
{
    protected $fillable = ['partner_id', 'partner_name', 'jobs', 'earnings', 'commission', 'pending', 'paid', 'status', 'metadata'];

    protected $casts = ['metadata' => 'array'];

    protected $appends = ['payout_type', 'booking_no', 'paypal_status', 'paypal_transaction_id', 'paypal_error'];

    public function getPayoutTypeAttribute(): string
    {
        return match (data_get($this->metadata, 'kind')) {
            'referral_redeem' => 'Referral redeem',
            'paypal_vendor_payment' => 'PayPal job payment',
            default => 'Withdrawal',
        };
    }

    public function getBookingNoAttribute(): ?string
    {
        return data_get($this->metadata, 'booking_no');
    }

    public function getPaypalStatusAttribute(): ?string
    {
        return data_get($this->metadata, 'paypal.status');
    }

    public function getPaypalTransactionIdAttribute(): ?string
    {
        return data_get($this->metadata, 'paypal.transaction_id') ?: data_get($this->metadata, 'paypal.batch_id');
    }

    public function getPaypalErrorAttribute(): ?string
    {
        return data_get($this->metadata, 'paypal.error');
    }
}
