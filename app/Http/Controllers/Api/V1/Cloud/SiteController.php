<?php

namespace App\Http\Controllers\Api\V1\Cloud;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\Site;
use App\Support\Access;
use App\Support\CurrentSite;
use App\Support\Sites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/** The sites a TuxCMS Cloud account works on: making one, moving between them, exporting and deleting. */
class SiteController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate(['name' => ['required', 'string', 'max:120']]);

        abort_if($user->email_verified_at === null, 403, 'Confirm your email first. The link is in your inbox.');

        $owned = $user->siteIds()->filter(fn (int $id) => app(CurrentSite::class)->run($id, fn () => Access::roleOf($user) === 'admin'))->count();
        if ($owned >= Sites::LIMIT && ! Access::isOwner($user)) {
            throw ValidationException::withMessages(['name' => 'An account can run up to '.Sites::LIMIT.' sites.']);
        }

        $site = Sites::create($user, trim($data['name']));
        app(CurrentSite::class)->set($site);

        return response()->json(['data' => UserResource::own($user->fresh())], 201);
    }

    /** Move to another site the account belongs to. */
    public function choose(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate(['site_id' => ['required', 'integer']]);

        $allowed = Access::isOwner($user) ? Site::whereKey($data['site_id'])->exists() : $user->siteIds()->contains($data['site_id']);
        abort_unless($allowed, 404);

        $user->forceFill(['current_site_id' => $data['site_id']])->save();
        app(CurrentSite::class)->set((int) $data['site_id']);

        return response()->json(['data' => UserResource::own($user->fresh())]);
    }

    public function export(Request $request): StreamedResponse
    {
        $this->ensureAdmin($request);
        $site = Site::findOrFail(app(CurrentSite::class)->id());
        $file = str($site->name)->slug()->append('-tuxcms-export-', now()->format('Y-m-d'), '.json');

        return response()->streamDownload(
            fn () => print (json_encode(Sites::export($site), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)),
            (string) $file,
            ['Content-Type' => 'application/json'],
        );
    }

    /** Deletes the current site, once its name is typed to confirm. */
    public function destroy(Request $request): JsonResponse
    {
        $this->ensureAdmin($request);
        $site = Site::findOrFail(app(CurrentSite::class)->id());

        $request->validate(['name' => ['required', 'string']]);
        if (trim($request->string('name')) !== $site->name) {
            throw ValidationException::withMessages(['name' => 'Type the site\'s name exactly to delete it.']);
        }

        Sites::delete($site);
        app(CurrentSite::class)->forget();

        return response()->json(['message' => 'Deleted', 'data' => UserResource::own($request->user()->fresh())]);
    }

    private function ensureAdmin(Request $request): void
    {
        abort_unless(Access::roleOf($request->user()) === 'admin', 403, 'Only an admin can do that.');
    }
}
