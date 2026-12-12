<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * The people who sign in to the dashboard, for whoever may manage users.
 *
 * There is still no public registration: an admin adds a person here with a
 * starting password to pass on, or on the server with `user:create`, and can
 * set a new password for anyone who forgets theirs. Nobody
 * can change the overall admin's role or remove it, change their own role,
 * remove themselves, or leave the site with no admin.
 *
 * The control panel reaches the same actions through signed fleet routes, with
 * nobody signed in here, so the same rules hold for it.
 */
class UserController extends Controller
{
    /**
     * Everyone who signs in. The overall admin's account is left out for the
     * site's own people: it belongs to whoever runs the install, and its email
     * is theirs to keep private. The overall admin themself, and the control
     * panel (signed in as nobody), see it.
     */
    public function index(Request $request): JsonResponse
    {
        $viewer = $request->user();
        $users = User::with('roles')
            // In the cloud an account can belong to other sites; list this one's people.
            ->when(CurrentSite::cloud(), fn ($query) => $query->whereHas('roles'))
            ->orderBy('name')->get()
            ->reject(fn (User $user) => $viewer !== null && Access::isOwner($user) && ! Access::isOwner($viewer))
            ->values();

        return response()->json([
            'data' => UserResource::collection($users),
            'roles' => collect(Access::ROLES)->map(fn ($permissions, $role) => [
                'name' => $role,
                'description' => Access::DESCRIPTIONS[$role],
                'permissions' => $permissions,
            ])->values(),
            'permissions' => collect(Access::PERMISSIONS)->map(fn ($description, $name) => compact('name', 'description'))->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        // An account can belong to several sites in the cloud, so it is not
        // one site's to make: its admin invites people instead.
        abort_if(CurrentSite::cloud(), 403, 'In TuxCMS Cloud, invite people instead.');

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', Password::min(8)],
            'role' => ['required', Rule::in(Access::roles())],
        ]);

        $user = User::create([
            'name' => $data['name'],
            'email' => $data['email'],
            'password' => Hash::make($data['password']),
        ]);
        $user->syncRoles([Access::isOwner($user) ? 'admin' : $data['role']]);

        return response()->json(['data' => new UserResource($user->load('roles'))], 201);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $this->ensureOnThisSite($user);

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'role' => ['sometimes', 'required', Rule::in(Access::roles())],
            'password' => ['sometimes', 'required', 'string', Password::min(8)],
        ]);

        // An account may belong to other sites too, so only its owner changes
        // its name or password there.
        if (CurrentSite::cloud() && ! $user->is($request->user()) && (isset($data['password']) || isset($data['name']))) {
            throw ValidationException::withMessages(['user' => 'Only they can change their own name or password.']);
        }

        if (array_key_exists('password', $data)) {
            $this->setPassword($request, $user, $data['password']);
        }

        if (array_key_exists('role', $data) && $data['role'] !== Access::roleOf($user)) {
            $this->guardRoleChange($request->user(), $user, $data['role']);
            $user->syncRoles([$data['role']]);
        }

        if (array_key_exists('name', $data)) {
            $user->update(['name' => $data['name']]);
        }

        return response()->json(['data' => new UserResource($user->fresh('roles'))]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->ensureOnThisSite($user);

        if (Access::isOwner($user)) {
            throw ValidationException::withMessages(['user' => 'The overall admin cannot be removed.']);
        }
        if ($request->user() && $user->is($request->user())) {
            throw ValidationException::withMessages(['user' => 'You cannot remove yourself.']);
        }
        if (Access::roleOf($user) === 'admin' && $this->admins() <= 1) {
            throw ValidationException::withMessages(['user' => 'The site needs at least one admin.']);
        }

        // Taken off this site. An account that belongs to no other site goes.
        $user->syncRoles([]);

        if ($user->siteIds()->isEmpty()) {
            $user->tokens()->delete();
            $user->delete();
        }

        return response()->json(['message' => 'Removed']);
    }

    /**
     * Give an account a new password. Whoever may manage users can set
     * anyone's, except the overall admin's, which only the overall admin sets
     * (here, or from the control panel they run). Everywhere the account was
     * signed in is signed out, apart from the session making the change.
     */
    private function setPassword(Request $request, User $user, string $password): void
    {
        $actor = $request->user();

        if (Access::isOwner($user) && $actor && ! $user->is($actor)) {
            throw ValidationException::withMessages(['password' => 'Only the overall admin can set their own password.']);
        }

        $user->forceFill(['password' => Hash::make($password)])->save();

        $token = $user->is($actor) ? $actor->currentAccessToken() : null;
        $current = $token instanceof PersonalAccessToken ? $token->getKey() : null;
        $user->tokens()->when($current, fn ($query) => $query->whereKeyNot($current))->delete();
    }

    private function guardRoleChange(?User $actor, User $user, string $role): void
    {
        if (Access::isOwner($user)) {
            throw ValidationException::withMessages(['role' => 'The overall admin is always an admin.']);
        }
        if ($actor && $user->is($actor)) {
            throw ValidationException::withMessages(['role' => 'You cannot change your own role.']);
        }
        if (Access::roleOf($user) === 'admin' && $role !== 'admin' && $this->admins() <= 1) {
            throw ValidationException::withMessages(['role' => 'The site needs at least one admin.']);
        }
    }

    /** In the cloud, only this site's people can be changed from it. */
    private function ensureOnThisSite(User $user): void
    {
        abort_if(CurrentSite::cloud() && ! $user->siteIds()->contains(app(CurrentSite::class)->id()), 404);
    }

    private function admins(): int
    {
        $owner = User::all()->first(fn (User $user) => Access::isOwner($user));

        return User::role('admin')->when($owner, fn ($query) => $query->whereKeyNot($owner->getKey()))->count() + ($owner ? 1 : 0);
    }
}
