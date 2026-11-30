<?php

namespace App\Support;

use App\Models\Service;
use App\Models\Setting;

/**
 * Service fee charged on a checkout, driven by the admin "Service Fee" settings group.
 *
 * Settings (group `service_fee`):
 *  - enabled     1/0   turn the fee on or off
 *  - fee_type    flat | percentage
 *  - amount      Rs. (flat) or % of the item total (percentage)
 *  - min_order   fee applies only when the item total is at least this (0 = always)
 *  - free_above  no fee when the item total is at least this (0 = never free)
 *  - max_fee     cap for a percentage fee (0 = no cap)
 *  - applies_to  comma-separated keywords matched against the booked service names (default "salon");
 *                the fee is charged only when a booked service matches. Blank = every service.
 */
class ServiceFeeCalculator
{
    public const DEFAULTS = [
        'enabled' => '1',
        'label' => 'Service fee',
        'fee_type' => 'flat',
        'amount' => '49',
        'min_order' => '0',
        'free_above' => '0',
        'max_fee' => '0',
        'applies_to' => 'salon',
    ];

    public function settings(): array
    {
        $stored = Setting::query()
            ->where('group', 'service_fee')
            ->pluck('value', 'key')
            ->all();

        $settings = array_merge(self::DEFAULTS, array_filter($stored, fn ($value) => $value !== null && $value !== ''));

        // A blank "applies_to" means "every service", so honour an explicitly saved empty value.
        if (array_key_exists('applies_to', $stored) && trim((string) $stored['applies_to']) === '') {
            $settings['applies_to'] = '';
        }

        return $settings;
    }

    /**
     * True when at least one booked service matches the "applies_to" keywords (e.g. salon services).
     */
    public function appliesToServices(array $serviceIds): bool
    {
        $keywords = collect(explode(',', strtolower((string) ($this->settings()['applies_to'] ?? ''))))
            ->map(fn ($keyword) => trim($keyword))
            ->filter()
            ->values();

        if ($keywords->isEmpty()) {
            return true;
        }

        $ids = array_values(array_filter(array_map('intval', $serviceIds)));
        if ($ids === []) {
            return false;
        }

        return Service::query()->whereIn('id', $ids)->pluck('name')
            ->contains(fn ($name) => $keywords->contains(fn ($keyword) => str_contains(strtolower((string) $name), $keyword)));
    }

    /**
     * @param  array<int>|null  $serviceIds  booked service ids; null skips the service check (legacy callers).
     */
    public function calculate(float $subtotal, ?array $serviceIds = null): float
    {
        if ($subtotal <= 0) {
            return 0.0;
        }

        if ($serviceIds !== null && ! $this->appliesToServices($serviceIds)) {
            return 0.0;
        }

        $config = $this->settings();

        if ((string) $config['enabled'] !== '1') {
            return 0.0;
        }

        $minOrder = max(0, (float) $config['min_order']);
        $freeAbove = max(0, (float) $config['free_above']);

        if ($subtotal < $minOrder || ($freeAbove > 0 && $subtotal >= $freeAbove)) {
            return 0.0;
        }

        $amount = max(0, (float) $config['amount']);

        if ($config['fee_type'] === 'percentage') {
            $fee = $subtotal * $amount / 100;
            $maxFee = max(0, (float) $config['max_fee']);

            if ($maxFee > 0) {
                $fee = min($fee, $maxFee);
            }

            return round($fee, 2);
        }

        return round($amount, 2);
    }
}
