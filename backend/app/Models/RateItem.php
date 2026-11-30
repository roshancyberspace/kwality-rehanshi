<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RateItem extends Model
{
    protected $fillable = ['service_id', 'sub_service_id', 'category_key', 'heading', 'name', 'price', 'labour_charge', 'status'];

    protected $with = ['service', 'subService'];

    protected $appends = ['service_name', 'sub_service_name'];

    public function service()
    {
        return $this->belongsTo(Service::class);
    }

    public function subService()
    {
        return $this->belongsTo(SubService::class);
    }

    public function getServiceNameAttribute(): ?string
    {
        return $this->service?->name;
    }

    public function getSubServiceNameAttribute(): ?string
    {
        return $this->subService?->name;
    }
}
