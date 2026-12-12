<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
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
        ]);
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
