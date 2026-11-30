<?php

namespace App\Http\Controllers\Api;

use App\Models\Setting;

class SettingController extends CrudController
{
    protected string $model = Setting::class;
    protected string $searchColumn = 'key';
    protected array $rules = ['group'=>['required','string','max:100'],'key'=>['required','string','max:100'],'value'=>['nullable','string'],'type'=>['nullable','string','max:50'],'metadata'=>['nullable','array']];

    /**
     * Public: the authorised signature configured under Invoice Settings, so other documents (e.g. the vendor ID card)
     * can reuse the very same signature. The image is also returned as a data URL to avoid cross-origin canvas limits.
     */
    public function invoiceSignature()
    {
        $path = (string) (Setting::query()->where('group', 'invoice')->where('key', 'signature_image')->value('value') ?? '');
        $path = ltrim(parse_url($path, PHP_URL_PATH) ?: $path, '/');

        if ($path === '') {
            return response()->json(['path' => null, 'data_url' => null]);
        }

        $full = realpath(public_path($path));
        $root = realpath(public_path());
        $dataUrl = null;

        if ($full && $root && str_starts_with($full, $root) && is_file($full) && filesize($full) <= 2 * 1024 * 1024) {
            $mime = mime_content_type($full) ?: '';
            if (str_starts_with($mime, 'image/')) {
                $dataUrl = 'data:'.$mime.';base64,'.base64_encode(file_get_contents($full));
            }
        }

        return response()->json(['path' => $path, 'data_url' => $dataUrl]);
    }

    /**
     * Public: company contact details from Admin Settings (contact group), used for the vendor ID card QR code.
     */
    public function companyContact()
    {
        $contact = Setting::query()
            ->where('group', 'contact')
            ->whereIn('key', ['phone', 'email', 'address'])
            ->pluck('value', 'key');

        return response()->json([
            'name' => 'KwalityCare',
            'phone' => (string) ($contact['phone'] ?? ''),
            'email' => (string) ($contact['email'] ?? ''),
            'address' => (string) ($contact['address'] ?? ''),
        ]);
    }

    protected function validatedData(\Illuminate\Http\Request $request): array
    {
        $data = parent::validatedData($request);

        // When updating gateway or settings, if secret fields are left empty or masked, preserve existing value
        if ($request->isMethod('patch') || $request->isMethod('put')) {
            $id = $request->route('setting') ?: $request->route('id');
            if ($id) {
                $existing = Setting::find($id);
                if ($existing && isset($data['metadata']) && is_array($data['metadata'])) {
                    $existingMeta = is_array($existing->metadata) ? $existing->metadata : [];
                    foreach (['secret_key', 'salt_key', 'client_secret', 'private_key', 'key_secret', 'api_secret', 'webhook_secret', 'password'] as $secretKey) {
                        if (
                            isset($existingMeta[$secretKey])
                            && (! isset($data['metadata'][$secretKey]) || $data['metadata'][$secretKey] === '' || $data['metadata'][$secretKey] === '••••••••')
                        ) {
                            $data['metadata'][$secretKey] = $existingMeta[$secretKey];
                        }
                    }
                }
            }
        }

        return $data;
    }

    protected function imageFields(): array
    {
        return ['value'];
    }

    protected function imageDirectory(): string
    {
        return 'settings-images';
    }
}
