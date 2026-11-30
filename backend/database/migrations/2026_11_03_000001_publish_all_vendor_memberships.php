<?php

use App\Models\Partner;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        Partner::query()->each(function (Partner $partner) {
            $metadata = $partner->metadata ?? [];
            $existing = $metadata['membership'] ?? [];
            $padded = str_pad((string) $partner->id, 5, '0', STR_PAD_LEFT);
            $services = $existing['authorized_services']
                ?? (is_array($partner->services) ? $partner->services : array_values(array_filter(array_map('trim', explode(',', (string) $partner->skill)))));

            $metadata['membership'] = array_merge([
                'authorized_services' => $services,
                'certificate_no' => 'RHC-CERT-'.$padded,
                'designation' => $partner->skill ?: 'Certified Service Professional',
                'id_card_no' => 'RHC-ID-'.$padded,
                'member_since' => optional($partner->created_at)->format('Y-m-d'),
                'public_note' => 'This vendor is authorized to provide listed services under KwalityCare standards.',
                'tier' => 'Certified',
            ], $existing, [
                'published' => true,
                'published_at' => $existing['published_at'] ?? now()->toISOString(),
                'updated_at' => now()->toISOString(),
            ]);

            $partner->update(['metadata' => $metadata]);
        });
    }

    public function down(): void
    {
        // Publishing is not reverted automatically.
    }
};
