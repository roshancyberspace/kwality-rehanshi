<?php

namespace App\Http\Controllers\Api;

use App\Models\ServicePackage;

class ServicePackageController extends CrudController
{
    protected bool $cacheable = false;
    protected string $model = ServicePackage::class;
    protected array $with = ['service', 'subService'];

    protected array $rules = [
        'service_id' => ['nullable', 'exists:services,id'],
        'sub_service_id' => ['nullable', 'exists:sub_services,id'],
        'category_key' => ['nullable', 'string', 'max:100'],
        'name' => ['required', 'string', 'max:255'],
        'banner_media' => ['nullable', 'string'],
        'gallery' => ['nullable', 'array'],
        'gallery.*' => ['string', 'max:2048'],
        'image' => ['nullable', 'string'],
        'price' => ['required', 'numeric'],
        'original_price' => ['nullable', 'numeric'],
        'duration' => ['nullable', 'string', 'max:100'],
        'rating' => ['nullable', 'numeric'],
        'jobs' => ['nullable', 'string', 'max:100'],
        'badge' => ['nullable', 'string', 'max:100'],
        'offer' => ['nullable', 'string', 'max:255'],
        'option_count' => ['nullable', 'string', 'max:100'],
        'option_ids' => ['nullable', 'array'],
        'option_ids.*' => ['integer'],
        'option_only' => ['nullable', 'boolean'],
        'builder' => ['nullable', 'array'],
        'description' => ['nullable', 'string'],
        'highlights' => ['nullable', 'array'],
        'included' => ['nullable', 'array'],
        'not_included' => ['nullable', 'array'],
        'process' => ['nullable', 'array'],
        'warranty' => ['nullable', 'string'],
        'sort_order' => ['nullable', 'integer'],
        'is_new_arrival' => ['nullable', 'boolean'],
        'status' => ['nullable', 'string', 'in:Active,Inactive'],
        'metadata' => ['nullable', 'array'],
    ];

    /**
     * Options must be other packages of the same sub-service; anything else is dropped.
     */
    protected function validatedData(\Illuminate\Http\Request $request): array
    {
        $data = parent::validatedData($request);

        if (array_key_exists('option_ids', $data)) {
            $subServiceId = $data['sub_service_id'] ?? $request->input('sub_service_id');
            $selfId = (int) ($request->route('service_package') ?? $request->route('id') ?? 0);

            if (! $subServiceId && $selfId) {
                $subServiceId = ServicePackage::query()->whereKey($selfId)->value('sub_service_id');
            }

            $ids = collect($data['option_ids'] ?? [])->map(fn ($id) => (int) $id)->filter()->unique()->reject(fn ($id) => $id === $selfId);

            $data['option_ids'] = $subServiceId
                ? ServicePackage::query()->whereIn('id', $ids->all())->where('sub_service_id', $subServiceId)->pluck('id')->map(fn ($id) => (int) $id)->values()->all()
                : [];
        }

        // "Make your own package": clean the setup and keep the listing price equal to the default build,
        // so cards, search and older app builds all show (and charge) what the customer gets by default.
        if (array_key_exists('builder', $data)) {
            $builder = app(\App\Support\PackageBuilder::class);
            $data['builder'] = $builder->normalizeConfig($data['builder']);

            if (! empty($data['builder']['enabled']) && ! empty($data['builder']['sections'])) {
                $build = $builder->price($data['builder']);
                if ($build['original_price'] > 0) {
                    $data['price'] = $build['price'];
                    $data['original_price'] = $build['original_price'] > $build['price'] ? $build['original_price'] : null;
                }
            }
        }

        return $data;
    }

    public function show(int|string $id)
    {
        return response()->json(
            ServicePackage::query()
                ->with(['service', 'subService'])
                ->findOrFail($id)
        );
    }

    public function store(\Illuminate\Http\Request $request)
    {
        $data = $this->fillSortOrder($this->validatedData($request));
        $item = ServicePackage::create($data);

        // Seed the detail sections (incl. the "We service all brands" list for this package's service).
        app(\App\Support\PackageDetailSectionSyncer::class)->syncPackage($item);

        if (($item->status ?? 'Active') === 'Active') {
            app(\App\Support\PushNotificationService::class)->sendNewServicePackage($item);
        }

        $this->clearModelCache();

        return response()->json($item, 201);
    }
}
