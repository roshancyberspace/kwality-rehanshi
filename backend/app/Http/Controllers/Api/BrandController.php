<?php

namespace App\Http\Controllers\Api;

use App\Models\Brand;

class BrandController extends CrudController
{
        protected bool $cacheable = true;
    protected string $model = Brand::class;
    protected array $with = ['service'];

    protected array $rules = [
        'name' => ['required', 'string', 'max:255'],
        'service_id' => ['nullable', 'exists:services,id'],
        'logo' => ['nullable', 'string'],
        'sort_order' => ['nullable', 'integer'],
        'status' => ['nullable', 'string', 'in:Active,Inactive'],
        'metadata' => ['nullable', 'array'],
    ];

    protected function imageFields(): array
    {
        return ['logo'];
    }
}
