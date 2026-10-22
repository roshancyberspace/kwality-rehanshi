<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorReferral extends Model
{
    protected $fillable = [
        'referrer_partner_id',
        'referred_partner_id',
        'referral_code',
        'referrer_name',
        'referred_name',
        'referred_phone',
        'status',
        'bonus_amount',
        'first_booking_id',
        'wallet_transaction_id',
        'qualified_at',
        'credited_at',
        'metadata',
    ];

    protected $casts = [
        'bonus_amount' => 'float',
        'qualified_at' => 'datetime',
        'credited_at' => 'datetime',
        'metadata' => 'array',
    ];

    protected $appends = ['first_booking_no', 'flags'];

    public function referrer()
    {
        return $this->belongsTo(Partner::class, 'referrer_partner_id');
    }

    public function referred()
    {
        return $this->belongsTo(Partner::class, 'referred_partner_id');
    }

    public function getFirstBookingNoAttribute(): ?string
    {
        return data_get($this->metadata, 'first_booking_no');
    }

    public function getFlagsAttribute(): string
    {
        return implode(', ', data_get($this->metadata, 'fraud_flags', []) ?: []);
    }
}
