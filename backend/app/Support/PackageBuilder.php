<?php

namespace App\Support;

use App\Models\ServicePackage;
use Illuminate\Support\Str;

/**
 * "Make your own package": a package whose content the customer picks from admin-defined sections.
 *
 * Stored config (service_packages.builder):
 * {
 *   enabled: bool, discount_percent: number, title: string,
 *   sections: [{ id, title, picker_title, max_select, items: [
 *     { id, name, price, selected, default_variant, variants: [{ id, name, price }] }
 *   ]}]
 * }
 * A customer's choice is a list of { item: <item id>, variant: <variant id|null> }.
 * Prices are always worked out here, never trusted from the client; the frontend mirrors this maths
 * in src/utils/packageBuilder.js.
 */
class PackageBuilder
{
    /**
     * Cleans admin input: drops empty rows and gives every section, item and variant a stable id.
     */
    public function normalizeConfig(mixed $config): ?array
    {
        if (! is_array($config)) {
            return null;
        }

        $sections = collect($config['sections'] ?? [])
            ->filter(fn ($section) => is_array($section) && trim((string) ($section['title'] ?? '')) !== '')
            ->map(function (array $section) {
                $items = collect($section['items'] ?? [])
                    ->filter(fn ($item) => is_array($item) && trim((string) ($item['name'] ?? '')) !== '')
                    ->map(function (array $item) {
                        $variants = collect($item['variants'] ?? [])
                            ->filter(fn ($variant) => is_array($variant) && trim((string) ($variant['name'] ?? '')) !== '')
                            ->map(fn (array $variant) => [
                                'id' => $this->id($variant['id'] ?? null),
                                'name' => trim((string) $variant['name']),
                                'price' => $this->money($variant['price'] ?? 0),
                            ])
                            ->values();

                        $defaultVariant = $variants->firstWhere('id', $item['default_variant'] ?? null) ?? $variants->first();

                        return [
                            'id' => $this->id($item['id'] ?? null),
                            'name' => trim((string) $item['name']),
                            'price' => $this->money($item['price'] ?? 0),
                            'selected' => filter_var($item['selected'] ?? false, FILTER_VALIDATE_BOOL),
                            'default_variant' => $defaultVariant['id'] ?? null,
                            'variants' => $variants->all(),
                        ];
                    })
                    ->values();

                return [
                    'id' => $this->id($section['id'] ?? null),
                    'title' => trim((string) $section['title']),
                    'picker_title' => trim((string) ($section['picker_title'] ?? '')),
                    'max_select' => max(0, (int) ($section['max_select'] ?? 0)),
                    'items' => $items->all(),
                ];
            })
            ->filter(fn (array $section) => count($section['items']) > 0)
            ->values()
            ->all();

        return [
            'enabled' => filter_var($config['enabled'] ?? false, FILTER_VALIDATE_BOOL),
            'title' => trim((string) ($config['title'] ?? '')),
            'discount_percent' => min(100, max(0, (float) ($config['discount_percent'] ?? 0))),
            'sections' => $sections,
        ];
    }

    public function isEnabled(?ServicePackage $package): bool
    {
        $config = $package?->builder;

        return is_array($config) && ! empty($config['enabled']) && ! empty($config['sections']);
    }

    public function defaultSelections(array $config): array
    {
        $selections = [];

        foreach ($config['sections'] ?? [] as $section) {
            foreach ($section['items'] ?? [] as $item) {
                if (! empty($item['selected'])) {
                    $selections[] = ['item' => $item['id'], 'variant' => $item['default_variant'] ?? null];
                }
            }
        }

        return $selections;
    }

    /**
     * Price of a build. Unknown items are dropped; a missing/unknown type falls back to the item's default type;
     * a section never holds more picks than its max_select. An empty or fully invalid choice means the default build.
     *
     * @return array{price: float, original_price: float, selections: array, picks: array, lines: array<int, string>, summary: string}
     */
    public function price(array $config, mixed $selections = null): array
    {
        $resolved = $this->resolve($config, is_array($selections) ? $selections : []);

        if ($resolved === []) {
            $resolved = $this->resolve($config, $this->defaultSelections($config));
        }

        $original = 0.0;
        $chosen = [];
        $picks = [];
        $linesBySection = [];

        foreach ($resolved as $pick) {
            $original += $pick['price'];
            $chosen[] = ['item' => $pick['item_id'], 'variant' => $pick['variant_id']];
            // Saved on the booking so admin, vendor and the invoice can list every pick with the price paid then.
            $picks[] = [
                'section' => $pick['section'],
                'name' => $pick['item_name'],
                'variant' => $pick['variant_name'],
                'price' => round($pick['price'], 2),
            ];
            $linesBySection[$pick['section']][] = $pick['variant_name']
                ? $pick['item_name'].' - '.$pick['variant_name']
                : $pick['item_name'];
        }

        $lines = [];
        foreach ($linesBySection as $title => $names) {
            $lines[] = $title.': '.implode(', ', $names);
        }

        $discount = (float) ($config['discount_percent'] ?? 0);
        $price = (float) round($original * (100 - $discount) / 100);

        return [
            'price' => $price,
            'original_price' => round($original, 2),
            'selections' => $chosen,
            'picks' => $picks,
            'lines' => $lines,
            'summary' => implode(' | ', $lines),
        ];
    }

    /**
     * Price of one cart line: a builder package uses the customer's build, anything else the package price.
     *
     * @return array{price: float, builder: ?array}
     */
    public function linePrice(ServicePackage $package, array $cartItem): array
    {
        if (! $this->isEnabled($package)) {
            return ['price' => round((float) $package->price, 2), 'builder' => null];
        }

        $build = $this->price($package->builder, $cartItem['builder'] ?? null);

        return ['price' => $build['price'], 'builder' => $build];
    }

    private function resolve(array $config, array $selections): array
    {
        $index = [];
        foreach ($config['sections'] ?? [] as $section) {
            foreach ($section['items'] ?? [] as $item) {
                $index[$item['id']] = ['section' => $section, 'item' => $item];
            }
        }

        $picked = [];
        $perSection = [];

        foreach ($selections as $selection) {
            $itemId = is_array($selection) ? ($selection['item'] ?? null) : null;
            if (! is_string($itemId) || ! isset($index[$itemId]) || isset($picked[$itemId])) {
                continue;
            }

            ['section' => $section, 'item' => $item] = $index[$itemId];
            $max = (int) ($section['max_select'] ?? 0);
            if ($max > 0 && ($perSection[$section['id']] ?? 0) >= $max) {
                continue;
            }

            $variants = collect($item['variants'] ?? []);
            $variant = $variants->firstWhere('id', $selection['variant'] ?? null)
                ?? $variants->firstWhere('id', $item['default_variant'] ?? null)
                ?? $variants->first();

            $perSection[$section['id']] = ($perSection[$section['id']] ?? 0) + 1;
            $picked[$itemId] = [
                'section' => $section['title'],
                'item_id' => $itemId,
                'item_name' => $item['name'],
                'variant_id' => $variant['id'] ?? null,
                'variant_name' => $variant['name'] ?? null,
                'price' => (float) ($variant['price'] ?? $item['price'] ?? 0),
            ];
        }

        return array_values($picked);
    }

    private function id(mixed $value): string
    {
        $value = is_scalar($value) ? trim((string) $value) : '';

        return $value !== '' ? Str::limit($value, 40, '') : Str::lower(Str::random(8));
    }

    private function money(mixed $value): float
    {
        return round(max(0, (float) $value), 2);
    }
}
