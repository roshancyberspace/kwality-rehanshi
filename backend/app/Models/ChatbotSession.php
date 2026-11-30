<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ChatbotSession extends Model
{
    protected $fillable = [
        'session_key',
        'customer_profile_id',
        'customer_name',
        'customer_phone',
        'status',
        'state',
        'context',
        'booking_id',
        'booking_no',
        'bookings_count',
        'messages_count',
        'needs_attention',
        'ip_address',
        'user_agent',
        'page_url',
        'last_message_at',
        'metadata',
    ];

    protected $casts = [
        'context' => 'array',
        'metadata' => 'array',
        'needs_attention' => 'boolean',
        'last_message_at' => 'datetime',
    ];

    public function messages()
    {
        return $this->hasMany(ChatbotMessage::class)->orderBy('id');
    }

    public function latestMessage()
    {
        return $this->hasOne(ChatbotMessage::class)->latestOfMany();
    }

    public function booking()
    {
        return $this->belongsTo(Booking::class);
    }

    public function customer()
    {
        return $this->belongsTo(CustomerProfile::class, 'customer_profile_id');
    }
}
