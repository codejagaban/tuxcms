<?php

namespace App\Http\Controllers\Api\V1\Cloud;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Mail\SiteInvitation;
use App\Models\Site;
use App\Models\SiteInvite;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Inviting people to a site in TuxCMS Cloud. Accounts can belong to several
 * sites, so a site's admin invites by email instead of making accounts, and
 * the person joins with the account they have or a new one.
 */
class InviteController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json(['data' => SiteInvite::where('expires_at', '>', now())->orderBy('email')->get()
            ->map(fn (SiteInvite $invite) => self::present($invite))]);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email:rfc', 'max:255'],
            'role' => ['required', Rule::in(Access::roles())],
        ]);

        $member = User::whereRaw('lower(email) = ?', [strtolower($data['email'])])->whereHas('roles')->exists();
        if ($member) {
            throw ValidationException::withMessages(['email' => 'They are already on this site.']);
        }

        $site = Site::findOrFail(app(CurrentSite::class)->id());
        [$invite, $token] = SiteInvite::send($data['email'], $data['role'], $request->user()->id);
        Mail::to($invite->email)->send(new SiteInvitation($invite, $token, $site->name, $request->user()->name));

        return response()->json(['data' => self::present($invite)], 201);
    }

    public function destroy(SiteInvite $invite): JsonResponse
    {
        $invite->delete();

        return response()->json(['message' => 'Withdrawn']);
    }

    /** What an invitation link is for, before signing in. */
    public function show(string $token): JsonResponse
    {
        $invite = SiteInvite::findByToken($token);
        abort_unless($invite, 404, 'This invitation has been used, withdrawn or has run out. Ask for a new one.');

        return response()->json(['data' => [
            'site' => $invite->site->name,
            'role' => $invite->role,
            'email' => $invite->email,
            'has_account' => User::whereRaw('lower(email) = ?', [$invite->email])->exists(),
        ]]);
    }

    /** Join the site, signed in as the account the invitation was sent to. */
    public function accept(Request $request, string $token): JsonResponse
    {
        $invite = SiteInvite::findByToken($token);
        abort_unless($invite, 404, 'This invitation has been used, withdrawn or has run out. Ask for a new one.');

        $user = $request->user();
        if (strcasecmp($user->email, $invite->email) !== 0) {
            abort(403, "This invitation was sent to {$invite->email}. Sign in with that account to accept it.");
        }

        self::join($user, $invite);
        app(CurrentSite::class)->set($invite->site_id);

        return response()->json(['data' => UserResource::own($user->fresh())]);
    }

    /** Puts the person on the invitation's site and uses the invitation up. */
    public static function join(User $user, SiteInvite $invite): void
    {
        app(CurrentSite::class)->run($invite->site_id, function () use ($user, $invite) {
            $user->syncRoles([$invite->role]);
        });

        // The invitation reached this inbox, which confirms the address.
        $user->forceFill([
            'email_verified_at' => $user->email_verified_at ?? now(),
            'current_site_id' => $invite->site_id,
        ])->save();

        $invite->delete();
    }

    private static function present(SiteInvite $invite): array
    {
        return [
            'id' => $invite->id,
            'email' => $invite->email,
            'role' => $invite->role,
            'expires_at' => $invite->expires_at->toIso8601String(),
        ];
    }
}
