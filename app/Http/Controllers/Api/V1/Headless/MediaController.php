<?php

namespace App\Http\Controllers\Api\V1\Headless;

use App\Http\Controllers\Controller;
use App\Support\PublicImage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Spatie\MediaLibrary\MediaCollections\Models\Media;

/**
 * One uploaded file for a site built elsewhere, by its id or by the address
 * a page's content uses for it, with its smaller copies. Only files already
 * served from the public disk; job applicants' CVs live elsewhere and never
 * pass through here.
 */
class MediaController extends Controller
{
    public function show(int $id): JsonResponse
    {
        return $this->found(Media::where('disk', 'public')->findOrFail($id));
    }

    /** GET public/media?url=/storage/12/room.jpg */
    public function lookup(Request $request): JsonResponse
    {
        $request->validate(['url' => ['required', 'string', 'max:2048']]);
        abort_unless(preg_match('~/storage/(\d+)/[^/?#]+$~', (string) parse_url($request->string('url'), PHP_URL_PATH), $parts), 404);

        return $this->show((int) $parts[1]);
    }

    private function found(Media $media): JsonResponse
    {
        $image = PublicImage::from($media->getUrl(), $media->getCustomProperty('alt_text'));

        return response()->json(['data' => [
            'id' => $media->id,
            'name' => $media->name,
            'file_name' => $media->file_name,
            'mime_type' => $media->mime_type,
            'size' => $media->size,
            ...$image,
        ]]);
    }
}
