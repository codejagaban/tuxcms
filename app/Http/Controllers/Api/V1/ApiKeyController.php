<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
use App\Support\PreviewSites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The site's keys: the public key, shown in full so it can be copied, and the
 * preview key, shown only once, when it is made or replaced.
 */
class ApiKeyController extends Controller
{
    public function index(): JsonResponse
    {
        $key = ApiKey::publicKey();

        $preview = ApiKey::previewKey();

        return response()->json([
            'public' => [
                'key' => $key->secret,
                'requests' => $key->requests,
                'last_used_at' => $key->last_used_at?->toAtomString(),
                'last_origin' => $key->last_origin,
                'created_at' => $key->created_at?->toAtomString(),
            ],
            'preview' => $preview ? $this->previewInfo($preview) : null,
            'preview_sites' => PreviewSites::all(),
        ]);
    }

    /**
     * The addresses of the sites built elsewhere, which "Preview on site"
     * opens. They are not part of the website, so saving them leaves nothing
     * to publish.
     */
    public function updatePreviewSites(Request $request): JsonResponse
    {
        $urls = $request->validate([
            'urls' => ['present', 'array', 'max:'.PreviewSites::MAX],
            'urls.*' => ['nullable', 'string', 'url:https,http', 'max:255'],
        ], [
            'urls.max' => 'Add up to '.PreviewSites::MAX.' addresses.',
            'urls.*.url' => 'Enter the full address, starting with https://.',
        ])['urls'];

        return response()->json(['preview_sites' => PreviewSites::save($urls)]);
    }

    /** Makes a new preview key and switches the old one off. The key shows only here. */
    public function replacePreview(Request $request): JsonResponse
    {
        [$preview, $plain] = ApiKey::replacePreviewKey($request->user()?->id);

        return response()->json(['preview' => $this->previewInfo($preview) + ['key' => $plain]], 201);
    }

    private function previewInfo(ApiKey $key): array
    {
        return [
            'prefix' => $key->prefix,
            'requests' => $key->requests,
            'last_used_at' => $key->last_used_at?->toAtomString(),
            'created_at' => $key->created_at?->toAtomString(),
        ];
    }
}
