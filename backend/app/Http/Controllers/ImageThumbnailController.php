<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * GET /thumbs/{width}/{path}.webp — a resized WebP copy of an uploaded image (e.g. /thumbs/480/service-images/a.png.webp).
 *
 * The copy is written to public/thumbs/{width}/{path}.webp, so every later request for it is served by the web server
 * as a plain static file and never reaches PHP again. Uploads are often multi-MB photos shown in 150-400px cards;
 * this is what keeps the storefront's image weight (and LCP) low.
 */
class ImageThumbnailController extends Controller
{
    /** Widths the website asks for; anything else is refused so the cache cannot be filled with arbitrary sizes. */
    public const WIDTHS = [96, 160, 240, 320, 480, 640, 960, 1280];

    /** Public upload folders that may be thumbnailed (never documents, KYC files or work photos). */
    public const FOLDERS = [
        'admin-notifications-images',
        'app-contents-images',
        'brands-images',
        'categories-images',
        'mobile-banners-images',
        'rate-items-images',
        'service-images',
        'service-package-sections-images',
        'service-packages-images',
        'settings-images',
        'sub-service-icons',
        'testimonials-images',
    ];

    public function __invoke(Request $request, int $width, string $path): BinaryFileResponse
    {
        abort_unless(in_array($width, self::WIDTHS, true), 404);
        abort_unless(str_ends_with($path, '.webp'), 404);

        $source = substr($path, 0, -5);
        abort_if($source === '' || str_contains($source, '..') || str_contains($source, '\\'), 404);
        $folder = explode('/', $source)[0];
        abort_unless(in_array($folder, self::FOLDERS, true), 404);
        abort_unless((bool) preg_match('/\.(jpe?g|png|webp|gif)$/i', $source), 404);

        $sourceFile = public_path($source);
        abort_unless(is_file($sourceFile), 404);

        $target = public_path("thumbs/{$width}/{$path}");
        if (! is_file($target) || filemtime($target) < filemtime($sourceFile)) {
            $this->render($sourceFile, $target, $width);
        }

        return response()->file($target, [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }

    private function render(string $sourceFile, string $target, int $width): void
    {
        abort_unless(function_exists('imagewebp'), 404);
        @ini_set('memory_limit', '512M');

        $info = @getimagesize($sourceFile);
        abort_unless($info !== false, 404);
        [$sourceWidth, $sourceHeight] = $info;

        $image = match ($info[2]) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($sourceFile),
            IMAGETYPE_PNG => @imagecreatefrompng($sourceFile),
            IMAGETYPE_WEBP => @imagecreatefromwebp($sourceFile),
            IMAGETYPE_GIF => @imagecreatefromgif($sourceFile),
            default => false,
        };
        abort_unless($image !== false, 404);

        if (! imageistruecolor($image)) {
            imagepalettetotruecolor($image);
        }

        // Never upscale: a small source is only re-encoded as WebP.
        if ($sourceWidth > $width) {
            $height = max(1, (int) round($sourceHeight * $width / $sourceWidth));
            $resized = imagecreatetruecolor($width, $height);
            imagealphablending($resized, false);
            imagesavealpha($resized, true);
            imagefill($resized, 0, 0, imagecolorallocatealpha($resized, 0, 0, 0, 127));
            imagecopyresampled($resized, $image, 0, 0, 0, 0, $width, $height, $sourceWidth, $sourceHeight);
            imagedestroy($image);
            $image = $resized;
        } else {
            imagealphablending($image, false);
            imagesavealpha($image, true);
        }

        $directory = dirname($target);
        if (! is_dir($directory)) {
            @mkdir($directory, 0755, true);
        }

        $temporary = $target.'.'.bin2hex(random_bytes(4)).'.tmp';
        $written = imagewebp($image, $temporary, 78);
        imagedestroy($image);
        abort_unless($written && is_file($temporary), 500);
        rename($temporary, $target);
    }
}
