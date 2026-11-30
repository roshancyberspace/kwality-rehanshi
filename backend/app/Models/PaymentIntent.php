<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentIntent extends Model
{
    protected $fillable = ['gateway', 'gateway_order_id', 'gateway_payment_id', 'amount', 'status', 'booking_id', 'customer_id', 'payload', 'metadata'];

    protected $casts = ['payload' => 'array', 'metadata' => 'array'];

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }
}
