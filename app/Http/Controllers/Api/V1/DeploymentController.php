<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\DeploymentResource;
use App\Http\Resources\UserResource;
use App\Models\Deployment;
use App\Models\User;
use App\Support\Access;
use App\Support\HeldSpam;
use App\Support\Site;
use App\Services\Fleet\FleetClient;
use App\Services\Fleet\Updater;
use App\Support\Fleet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use RuntimeException;

/**
 * The control panel: every install of TuxCMS, how each is doing, and a way in
 * to each one's dashboard. Reached only through EnsureFleetPanel.
 */
class DeploymentController extends Controller
{
    public function __construct(private FleetClient $client) {}

    public function index(): JsonResponse
    {
        $updater = app(Updater::class);

        return response()->json([
            'data' => DeploymentResource::collection(Deployment::orderBy('name')->get()),
            'panel' => [
                // This install's own figures, the same as each site reports.
                'status' => Fleet::status(),
                'release' => Fleet::release(),
                'latest' => $updater->latest(),
                'update' => $updater->state(),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);
        $deployment = new Deployment($data);
        $deployment->fill(['last_status' => $this->probe($deployment), 'last_checked_at' => now()])->save();

        return response()->json(['data' => new DeploymentResource($deployment)], 201);
    }

    public function update(Request $request, Deployment $deployment): JsonResponse
    {
        $data = $this->validated($request, $deployment);
        $deployment->fill(array_filter($data, fn ($value) => filled($value)));

        if ($deployment->isDirty(['url', 'key'])) {
            $deployment->fill(['last_status' => $this->probe($deployment), 'last_error' => null, 'last_checked_at' => now()]);
        }
        $deployment->save();

        return response()->json(['data' => new DeploymentResource($deployment)]);
    }

    public function destroy(Deployment $deployment): JsonResponse
    {
        $deployment->delete();

        return response()->json(['message' => "{$deployment->name} is no longer managed here."]);
    }

    public function check(Deployment $deployment): JsonResponse
    {
        return response()->json(['data' => new DeploymentResource($this->client->check($deployment))]);
    }

    public function checkAll(): JsonResponse
    {
        $deployments = Deployment::orderBy('name')->get()->map(fn (Deployment $d) => $this->client->check($d));

        return response()->json(['data' => DeploymentResource::collection($deployments)]);
    }

    /** Asks a site to update itself to the latest release. */
    public function upgrade(Deployment $deployment): JsonResponse
    {
        if ($problem = $this->askToUpdate($deployment)) {
            return response()->json(['message' => $problem], 502);
        }

        return response()->json(['data' => new DeploymentResource($this->client->check($deployment))], 202);
    }

    /**
     * Asks every site that is behind the latest release to update, and then
     * this panel if it is behind too. A site already updating is left to it,
     * and one that cannot be asked is named in `failed` while the rest go on.
     */
    public function upgradeAll(Updater $updater): JsonResponse
    {
        if (! ($latest = $updater->latest())) {
            return response()->json(['message' => 'Could not find the latest release just now. Try again in a moment.'], 502);
        }

        $behind = fn (?string $release, ?array $update) => filled($release) && $release !== 'unknown'
            && strtok($release, ' ') !== $latest['commit']
            && ! in_array($update['status'] ?? null, ['queued', 'running'], true);

        $asked = [];
        $failed = [];
        $deployments = Deployment::orderBy('name')->get();

        foreach ($deployments as $deployment) {
            if (! $behind($deployment->last_status['release'] ?? null, $deployment->last_status['update'] ?? null)) {
                continue;
            }

            if ($problem = $this->askToUpdate($deployment)) {
                $failed[] = ['id' => $deployment->id, 'name' => $deployment->name, 'message' => $problem];
            } else {
                $asked[] = $deployment->name;
                $this->client->check($deployment);
            }
        }

        // Last, so the panel is still itself while it asks the sites.
        $panel = $behind(Fleet::release(), $updater->state()) ? $updater->start() : null;

        return response()->json([
            'data' => DeploymentResource::collection($deployments),
            'asked' => $asked,
            'failed' => $failed,
            'panel' => $panel,
        ], $asked || $panel ? 202 : 200);
    }

    /** Asks the site to update. Returns what went wrong, or null when it is under way. */
    private function askToUpdate(Deployment $deployment): ?string
    {
        try {
            [$status, $body] = $this->client->forward($deployment, 'POST', 'api/v1/fleet/update');
        } catch (RuntimeException $e) {
            return $e->getMessage();
        }

        return $status === 202 ? null : ($body['message'] ?? "The site answered with an error ({$status}).");
    }

    /** Asks this panel to update itself; it starts at once in the background. */
    public function selfUpdate(Updater $updater): JsonResponse
    {
        return response()->json(['data' => $updater->start()], 202);
    }

    /** A one-time code a new site uses to add itself: `php artisan fleet:join`. */
    public function joinCode(): JsonResponse
    {
        $code = Fleet::issueJoinCode();
        $panel = rtrim(config('app.url'), '/');

        return response()->json(['data' => [
            'code' => $code,
            'command' => "php artisan fleet:join {$panel} {$code}",
            'expires_at' => now()->addSeconds(Fleet::JOIN_TTL)->toAtomString(),
        ]], 201);
    }

    /**
     * A site adding itself with a join code (no sign-in: the code is the
     * proof). The panel keeps the site only once it can reach it with the key
     * it sent, and the code is spent only then, so a mistake can be retried.
     */
    public function join(Request $request): JsonResponse
    {
        abort_unless(config('tuxcms.fleet.panel'), 404);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:100'],
            'url' => ['required', 'url:http,https', 'max:255'],
            'name' => ['required', 'string', 'max:120'],
            'key' => ['required', 'string', 'starts_with:tuxfleet_', 'max:200'],
        ]);

        if (! Fleet::joinCodeValid($data['code'])) {
            return response()->json(['message' => 'That join code is not valid any more. Get a new one from the panel.'], 422);
        }

        $url = rtrim($data['url'], '/');
        $deployment = Deployment::firstOrNew(['url' => $url]);
        $deployment->fill(['name' => $deployment->exists ? $deployment->name : $data['name'], 'key' => $data['key']]);

        try {
            $status = $this->client->probe($deployment);
        } catch (RuntimeException $e) {
            return response()->json(['message' => 'The panel could not reach this site at '.$url.': '.$e->getMessage()], 422);
        }

        $deployment->fill(['last_status' => $status, 'last_error' => null, 'last_checked_at' => now()])->save();
        Fleet::spendJoinCode($data['code']);

        return response()->json(['data' => ['name' => $deployment->name, 'url' => $deployment->url]], 201);
    }

    /** A one-time link that opens the install's dashboard, signed in. */
    public function enter(Deployment $deployment): JsonResponse
    {
        try {
            $entry = $this->client->entry($deployment);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json(['data' => $entry]);
    }

    /**
     * The people who sign in to a site, and changes to them, passed on to
     * the site, which applies the same rules as its own Users screen.
     */
    public function people(Request $request, Deployment $deployment, ?int $person = null): JsonResponse
    {
        $path = 'api/v1/fleet/users'.($person ? "/{$person}" : '');
        $data = $request->isMethod('GET') || $request->isMethod('DELETE')
            ? null
            : $request->only(['name', 'email', 'password', 'role']);

        try {
            [$status, $body] = $this->client->forward($deployment, $request->method(), $path, $data);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json($body, $status);
    }

    /**
     * Everyone who signs in anywhere: this panel's own people, then each
     * site's, each tagged with where they sign in. A site that does not
     * answer is listed with its error instead of holding up the rest.
     */
    public function everyone(Request $request): JsonResponse
    {
        $sites = [[
            'id' => null,
            'name' => Site::name(),
            'url' => rtrim(config('app.url'), '/'),
            'error' => null,
        ]];
        $people = User::with('roles')->orderBy('name')->get()
            ->map(fn (User $user) => [...(new UserResource($user))->toArray($request), 'site_id' => null])
            ->all();

        foreach (Deployment::orderBy('name')->get() as $deployment) {
            $site = ['id' => $deployment->id, 'name' => $deployment->name, 'url' => $deployment->url, 'error' => null];

            try {
                [$status, $body] = $this->client->forward($deployment, 'GET', 'api/v1/fleet/users');
                if ($status !== 200 || ! is_array($body['data'] ?? null)) {
                    throw new RuntimeException("The site answered with an error ({$status}).");
                }
                foreach ($body['data'] as $person) {
                    $people[] = [...$person, 'site_id' => $deployment->id];
                }
            } catch (RuntimeException $e) {
                $site['error'] = $e->getMessage();
            }

            $sites[] = $site;
        }

        return response()->json([
            'data' => $people,
            'sites' => $sites,
            'roles' => collect(Access::ROLES)->map(fn ($permissions, $role) => [
                'name' => $role,
                'description' => Access::DESCRIPTIONS[$role],
                'permissions' => $permissions,
            ])->values(),
        ]);
    }

    /**
     * What the spam filter holds on every site: this panel's own, then each
     * site's, each tagged with where it is held. A site that does not answer
     * is listed with its error instead of holding up the rest.
     */
    public function spam(): JsonResponse
    {
        $own = HeldSpam::list();
        $sites = [['id' => null, 'name' => Site::name(), 'url' => rtrim(config('app.url'), '/'), 'total' => $own['total'], 'error' => null]];
        $items = array_map(fn ($item) => [...$item, 'site_id' => null], $own['data']);

        foreach (Deployment::orderBy('name')->get() as $deployment) {
            $site = ['id' => $deployment->id, 'name' => $deployment->name, 'url' => $deployment->url, 'total' => 0, 'error' => null];

            try {
                [$status, $body] = $this->client->forward($deployment, 'GET', 'api/v1/fleet/spam');
                if ($status !== 200 || ! is_array($body['data'] ?? null)) {
                    throw new RuntimeException("The site answered with an error ({$status}).");
                }
                $site['total'] = (int) ($body['total'] ?? count($body['data']));
                foreach ($body['data'] as $item) {
                    $items[] = [...$item, 'site_id' => $deployment->id];
                }
            } catch (RuntimeException $e) {
                $site['error'] = $e->getMessage();
            }

            $sites[] = $site;
        }

        usort($items, fn ($a, $b) => strcmp((string) ($b['created_at'] ?? ''), (string) ($a['created_at'] ?? '')));

        return response()->json(['data' => $items, 'sites' => $sites]);
    }

    /** Delete the held messages chosen, on whichever sites they are held. */
    public function deleteSpam(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:500'],
            'items.*.site_id' => ['nullable', 'integer'],
            'items.*.kind' => ['required', Rule::in(['enquiry', 'application'])],
            'items.*.id' => ['required', 'integer'],
        ]);

        $bySite = collect($validated['items'])->groupBy(fn ($item) => $item['site_id'] ?? 'here');

        return $this->acrossSites($bySite->keys()->all(), function (?Deployment $deployment, $key) use ($bySite) {
            $items = $bySite[$key];
            $enquiries = $items->where('kind', 'enquiry')->pluck('id')->all();
            $applications = $items->where('kind', 'application')->pluck('id')->all();

            return $deployment
                ? $this->client->forward($deployment, 'POST', 'api/v1/fleet/spam/delete', ['enquiries' => $enquiries, 'applications' => $applications])
                : [200, ['deleted' => HeldSpam::delete($enquiries, $applications)]];
        });
    }

    /** Delete everything held, on one site or on every site. */
    public function deleteAllSpam(Request $request): JsonResponse
    {
        $validated = $request->validate(['site_id' => ['nullable', 'integer'], 'everywhere' => ['boolean']]);

        $keys = ($validated['everywhere'] ?? false)
            ? ['here', ...Deployment::orderBy('name')->pluck('id')->all()]
            : [$validated['site_id'] ?? 'here'];

        return $this->acrossSites($keys, fn (?Deployment $deployment) => $deployment
            ? $this->client->forward($deployment, 'POST', 'api/v1/fleet/spam/delete-all', [])
            : [200, ['deleted' => HeldSpam::deleteAll()]]);
    }

    /** Send one held message on to its site's inbox after all. */
    public function releaseSpam(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'site_id' => ['nullable', 'integer'],
            'kind' => ['required', Rule::in(['enquiry', 'application'])],
            'id' => ['required', 'integer'],
        ]);

        if (empty($validated['site_id'])) {
            $result = HeldSpam::release($validated['kind'], $validated['id']);

            return response()->json($result['body'], $result['status']);
        }

        try {
            [$status, $body] = $this->client->forward(Deployment::findOrFail($validated['site_id']), 'POST', 'api/v1/fleet/spam/release', [
                'kind' => $validated['kind'], 'id' => $validated['id'],
            ]);
        } catch (RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 502);
        }

        return response()->json($body, $status);
    }

    /**
     * Run one step on each site named ("here" is this panel), adding up what
     * was deleted and naming any site that failed instead of stopping.
     *
     * @param  array<int, int|string>  $keys
     */
    private function acrossSites(array $keys, callable $step): JsonResponse
    {
        $deleted = 0;
        $failed = [];

        foreach ($keys as $key) {
            $deployment = $key === 'here' ? null : Deployment::find($key);
            if ($key !== 'here' && ! $deployment) {
                continue;
            }

            try {
                [$status, $body] = $step($deployment, $key);
                if ($status !== 200) {
                    throw new RuntimeException($body['message'] ?? "The site answered with an error ({$status}).");
                }
                $deleted += (int) ($body['deleted'] ?? 0);
            } catch (RuntimeException $e) {
                $failed[] = ($deployment?->name ?? Site::name()).': '.$e->getMessage();
            }
        }

        $message = $deleted === 1 ? 'Deleted 1 held message.' : "Deleted {$deleted} held messages.";

        return response()->json([
            'deleted' => $deleted,
            'failed' => $failed,
            'message' => $failed ? $message.' Some sites could not be reached.' : $message,
        ], $failed && $deleted === 0 ? 502 : 200);
    }

    private function validated(Request $request, ?Deployment $deployment = null): array
    {
        $creating = $deployment === null;

        $data = $request->validate([
            'name' => [$creating ? 'required' : 'sometimes', 'string', 'max:120'],
            'url' => [$creating ? 'required' : 'sometimes', 'url:http,https', 'max:255'],
            'key' => [$creating ? 'required' : 'nullable', 'string', 'starts_with:tuxfleet_', 'max:200'],
        ], [
            'key.starts_with' => 'That is not a fleet key. Run php artisan fleet:key on the site and paste what it prints.',
        ]);

        if (isset($data['url'])) {
            $data['url'] = rtrim($data['url'], '/');
            $request->merge(['url' => $data['url']])->validate([
                'url' => [Rule::unique('deployments', 'url')->ignore($deployment?->id)],
            ], ['url.unique' => 'That site is already in the panel.']);
        }

        return $data;
    }

    private function probe(Deployment $deployment): array
    {
        try {
            return $this->client->probe($deployment);
        } catch (RuntimeException $e) {
            throw ValidationException::withMessages(['url' => $e->getMessage()]);
        }
    }
}
