<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Brand extends Model
{
    protected $fillable = [
        'name',
        'service_id',
        'logo',
        'sort_order',
        'status',
        'metadata',
    ];

    protected $casts = [
        'metadata' => 'array',
    ];

    protected $appends = ['service_name'];

    public function service()
    {
        return $this->belongsTo(Service::class);
    }

    public function getServiceNameAttribute(): ?string
    {
        return $this->service?->name;
    }
}
