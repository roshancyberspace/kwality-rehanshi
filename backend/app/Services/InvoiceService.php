<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Invoice;
use App\Models\Setting;
use Illuminate\Support\Str;

class InvoiceService
{
    public function generateForBooking(Booking $booking, bool $force = false)
    {
        $status = strtolower((string) $booking->status);
        if (str_contains($status, 'cancel') || str_contains($status, 'reject')) {
            abort(422, 'Invoice is not available for cancelled or rejected bookings.');
        }

        if (!$force) {
            $existing = Invoice::where('booking_id', $booking->id)->first();
            if ($existing) {
                return $this->withLiveInvoiceImages($existing);
            }
        }

        $appSettings = $this->getNormalizedSettings();
        $invoiceNumber = Str::upper(Str::random(10));
        
        $existingInvoice = Invoice::where('booking_id', $booking->id)->first();
        if ($existingInvoice) {
            $invoiceNumber = $existingInvoice->invoice_number;
        }

        $bookingForInvoice = clone $booking;
        $bookingForInvoice->load('extraItems');

        $invoice = Invoice::updateOrCreate(
            ['booking_id' => $booking->id],
            [
                'invoice_number' => $invoiceNumber,
                'data' => [
                    'appSettings' => $appSettings,
                    'order' => $bookingForInvoice,
                ],
            ]
        );

        return $invoice;
    }

    /**
     * Stored invoices keep a snapshot of the settings, but the logo, signature and QR are letterhead:
     * always show the ones currently uploaded under Invoice Settings. Nothing is written back.
     */
    private function withLiveInvoiceImages(Invoice $invoice): Invoice
    {
        $data = $invoice->data ?? [];
        $live = Setting::query()
            ->where('group', 'invoice')
            ->whereIn('key', ['logo_image', 'signature_image', 'qr_image'])
            ->get();

        foreach ($live as $item) {
            $data['appSettings']['invoice'][$item->key] = array_merge(
                $data['appSettings']['invoice'][$item->key] ?? [],
                ['type' => $item->type, 'value' => $item->value]
            );
        }

        $invoice->setAttribute('data', $data);

        return $invoice;
    }

    private function getNormalizedSettings()
    {
        $settings = Setting::all()->groupBy('group');
        $normalized = [];
        
        foreach ($settings as $group => $rows) {
            $normalized[$group] = [];
            foreach ($rows as $item) {
                $metadata = $item->metadata ?? [];
                $enabled = $item->type === 'boolean' 
                    ? ($item->value === '1' || $item->value === true || $item->value === 1) 
                    : ($metadata['enabled'] ?? false);
                
                $normalized[$group][$item->key] = array_merge($metadata, [
                    'enabled' => $enabled,
                    'type' => $item->type,
                    'value' => $item->value,
                ]);
            }
        }
        
        return $normalized;
    }
}
