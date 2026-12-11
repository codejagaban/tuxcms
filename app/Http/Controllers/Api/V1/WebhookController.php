<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Webhook;
use App\Support\PublishHooks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The addresses Publish calls, managed by an admin in Settings. An address
 * goes in whole but only comes back cut short, as it often holds a secret.
 */
class WebhookController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => Webhook::orderBy('id')->get()->map(fn (Webhook $hook) => self::present($hook))]);
    }

    public function store(Request $request): JsonResponse
    {
        $hook = Webhook::create($this->validated($request));

        return response()->json(['data' => self::present($hook), 'message' => 'Webhook added. It is called the next time you publish.'], 201);
    }

    public function update(Request $request, Webhook $webhook): JsonResponse
    {
        $data = $this->validated($request, $webhook);
        if (blank($data['url'] ?? null)) {
            unset($data['url']);
        }
        $webhook->update($data);

        return response()->json(['data' => self::present($webhook), 'message' => 'Webhook saved.']);
    }

    public function destroy(Webhook $webhook): JsonResponse
    {
        $webhook->delete();

        return response()->json(['message' => "“{$webhook->name}” is removed. Publish no longer calls it."]);
    }

    /** Call it once now, without publishing. */
    public function test(Webhook $webhook): JsonResponse
    {
        $result = PublishHooks::test($webhook);

        return response()->json([
            'data' => self::present($webhook->fresh()),
            'message' => $result['ok'] ? "{$webhook->name} answered {$result['status']}." : "{$webhook->name}: {$result['error']}",
        ], $result['ok'] ? 200 : 422);
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, ?Webhook $existing = null): array
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            // Blank on an edit keeps the saved one, so the screen never needs it.
            'url' => [$existing ? 'nullable' : 'required', 'string', 'max:2000', 'url', function ($attribute, $value, $fail) {
                if (filled($value) && ! Webhook::allowed($value)) {
                    $fail('Use an https address on the internet, such as a Vercel or Netlify deploy hook.');
                }
            }],
            'areas' => ['nullable', 'array'],
            'areas.*' => [Rule::in(Webhook::AREAS)],
        ], [
            'name.required' => 'Name it after the site it rebuilds.',
            'url.required' => 'Paste the address to call.',
            'url.url' => 'That is not a web address.',
        ]);

        $validated['name'] = trim($validated['name']);
        $validated['areas'] = empty($validated['areas']) ? null : array_values(array_unique($validated['areas']));

        return $validated;
    }

    /** @return array<string, mixed> */
    public static function present(Webhook $hook): array
    {
        return [
            'id' => $hook->id,
            'name' => $hook->name,
            'url' => $hook->maskedUrl(),
            'areas' => $hook->areas,
            'last_called_at' => $hook->last_called_at?->toAtomString(),
            'last_status' => $hook->last_status,
            'last_error' => $hook->last_error,
        ];
    }
}
