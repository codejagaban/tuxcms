<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
use App\Models\Setting;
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
            'preview_site_url' => (string) Setting::getString('preview_site_url'),
        ]);
    }

    /**
     * The address of the site built elsewhere, which "Preview on site" opens.
     * It is not part of the website, so saving it leaves nothing to publish.
     */
    public function updatePreviewSite(Request $request): JsonResponse
    {
        $url = $request->validate([
            'url' => ['nullable', 'url:https,http', 'max:255'],
        ], [
            'url.url' => 'Enter the full address, starting with https://.',
        ])['url'] ?? '';

        Setting::set('preview_site_url', rtrim((string) $url, '/'), 'general');

        return response()->json(['preview_site_url' => (string) Setting::getString('preview_site_url')]);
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
