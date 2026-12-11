<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
use Illuminate\Http\JsonResponse;

/** The site's public key, shown in full in Settings so it can be copied. */
class ApiKeyController extends Controller
{
    public function index(): JsonResponse
    {
        $key = ApiKey::publicKey();

        return response()->json(['public' => [
            'key' => $key->secret,
            'requests' => $key->requests,
            'last_used_at' => $key->last_used_at?->toAtomString(),
            'last_origin' => $key->last_origin,
            'created_at' => $key->created_at?->toAtomString(),
        ]]);
    }
}
