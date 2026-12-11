<?php

namespace App\Support;

use App\Models\Webhook;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Calls the webhooks after a publish, all at once, and notes how each one
 * answered. A webhook that fails never fails the publish.
 */
class PublishHooks
{
    public const TIMEOUT = 8;

    /**
     * @param  array<int, string>  $changed  From PublishState::changedAreas().
     * @return array<int, array{id: int, name: string, ok: bool, status: int|null, error: string|null}>
     */
    public static function fire(array $changed, ?string $publishedAt = null): array
    {
        $hooks = Webhook::all()->filter(fn (Webhook $hook) => $hook->wants($changed))->values();

        return self::call($hooks->all(), [
            'event' => 'publish',
            'site' => Site::url(),
            'published_at' => $publishedAt ?? now()->toAtomString(),
            'changed' => $changed,
        ]);
    }

    /** One call to one webhook, from the Test button. */
    public static function test(Webhook $hook): array
    {
        return self::call([$hook], ['event' => 'test', 'site' => Site::url(), 'sent_at' => now()->toAtomString()])[0];
    }

    /**
     * @param  array<int, Webhook>  $hooks
     * @return array<int, array{id: int, name: string, ok: bool, status: int|null, error: string|null}>
     */
    private static function call(array $hooks, array $payload): array
    {
        if ($hooks === []) {
            return [];
        }

        $responses = Http::pool(fn (Pool $pool) => array_map(
            fn (Webhook $hook) => $pool->as((string) $hook->id)
                ->timeout(self::TIMEOUT)
                ->withoutRedirecting()
                ->withUserAgent('TuxCMS')
                ->acceptJson()
                ->post($hook->url, $payload),
            array_filter($hooks, fn (Webhook $hook) => Webhook::allowed($hook->url)),
        ));

        return array_map(function (Webhook $hook) use ($responses) {
            $response = $responses[(string) $hook->id] ?? null;
            [$ok, $status, $error] = match (true) {
                $response === null => [false, null, 'The address is not allowed.'],
                $response instanceof Response => [$response->successful(), $response->status(), $response->successful() ? null : "It answered {$response->status()}."],
                $response instanceof Throwable => [false, null, self::reason($response)],
                default => [false, null, 'No answer.'],
            };

            $hook->forceFill(['last_called_at' => now(), 'last_status' => $status, 'last_error' => $error])->save();

            return ['id' => $hook->id, 'name' => $hook->name, 'ok' => $ok, 'status' => $status, 'error' => $error];
        }, $hooks);
    }

    private static function reason(Throwable $error): string
    {
        $message = $error->getMessage();

        return match (true) {
            str_contains($message, 'timed out') || str_contains($message, 'Timeout') => 'No answer within '.self::TIMEOUT.' seconds.',
            str_contains($message, 'resolve host') => 'That address could not be found.',
            default => 'It could not be reached.',
        };
    }
}
