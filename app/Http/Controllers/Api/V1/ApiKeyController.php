<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The site's API keys, managed by an admin in Settings: one public key, always
 * shown in full, and any number of secret (preview) keys, each sent back once
 * when it is made and after that only as "e3cb···cdc9".
 */
class ApiKeyController extends Controller
{
    public function index(): JsonResponse
    {
        $public = ApiKey::publicKey();

        return response()->json([
            'public' => self::present($public) + ['key' => $public->secret],
            'data' => ApiKey::where('kind', ApiKey::PREVIEW)->latest('id')->get()->map(fn (ApiKey $key) => self::present($key)),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            // The public key is made for the site; only secret keys are added.
            'kind' => ['sometimes', Rule::in([ApiKey::PREVIEW])],
        ], [
            'name.required' => 'Name the key after the site that will use it.',
        ]);

        [$key, $plain] = ApiKey::issue(trim($validated['name']), ApiKey::PREVIEW, $request->user()->id);

        return response()->json([
            'data' => self::present($key->fresh()),
            'key' => $plain,
            'message' => 'Key made. Copy it now: it is not shown again.',
        ], 201);
    }

    public function destroy(ApiKey $apiKey): JsonResponse
    {
        if ($apiKey->kind === ApiKey::CONTENT) {
            return response()->json(['message' => 'The public key stays. Delete secret keys only.'], 422);
        }

        $apiKey->delete();

        return response()->json(['message' => "“{$apiKey->name}” is deleted. Sites using it can no longer read drafts."]);
    }

    /** @return array<string, mixed> */
    public static function present(ApiKey $key): array
    {
        return [
            'id' => $key->id,
            'name' => $key->name,
            'kind' => $key->kind,
            'prefix' => $key->prefix,
            'masked' => $key->masked(),
            'requests' => $key->requests,
            'last_used_at' => $key->last_used_at?->toAtomString(),
            'last_origin' => $key->last_origin,
            'created_at' => $key->created_at?->toAtomString(),
        ];
    }
}
