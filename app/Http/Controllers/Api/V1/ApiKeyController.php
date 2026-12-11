<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ApiKey;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The site's API keys, managed by an admin in Settings. A new key is sent
 * back once, when it is made; after that only its first few characters are.
 */
class ApiKeyController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => ApiKey::latest('id')->get()->map(fn (ApiKey $key) => self::present($key))]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'kind' => ['sometimes', Rule::in(ApiKey::KINDS)],
        ], [
            'name.required' => 'Name the key after the site that will use it.',
        ]);

        [$key, $plain] = ApiKey::issue(trim($validated['name']), $validated['kind'] ?? ApiKey::CONTENT, $request->user()->id);

        return response()->json([
            'data' => self::present($key->fresh()),
            'key' => $plain,
            'message' => 'Key made. Copy it now: it is not shown again.',
        ], 201);
    }

    public function destroy(ApiKey $apiKey): JsonResponse
    {
        $apiKey->delete();

        return response()->json(['message' => "“{$apiKey->name}” is deleted. Sites using it can no longer read content."]);
    }

    /** @return array<string, mixed> */
    public static function present(ApiKey $key): array
    {
        return [
            'id' => $key->id,
            'name' => $key->name,
            'kind' => $key->kind,
            'prefix' => $key->prefix,
            'requests' => $key->requests,
            'last_used_at' => $key->last_used_at?->toAtomString(),
            'last_origin' => $key->last_origin,
            'created_at' => $key->created_at?->toAtomString(),
        ];
    }
}
