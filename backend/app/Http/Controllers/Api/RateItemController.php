<?php

namespace App\Http\Controllers\Api;

use App\Models\RateItem;

class RateItemController extends CrudController
{
    protected bool $cacheable = false;
    protected string $model = RateItem::class;
    protected array $with = ['service', 'subService'];

    protected array $rules = [
        'service_id' => ['required', 'exists:services,id'],
        'sub_service_id' => ['nullable', 'exists:sub_services,id'],
        'category_key' => ['nullable', 'string', 'max:255'],
        'heading' => ['required', 'string', 'max:255'],
        'name' => ['required', 'string', 'max:255'],
        'price' => ['required', 'numeric', 'min:0'],
        'labour_charge' => ['nullable', 'numeric', 'min:0'],
        'status' => ['nullable', 'string', 'in:Active,Inactive'],
    ];
}
