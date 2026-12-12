<?php

namespace App\Http\Controllers\Api\V1\Cloud;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Mail\ConfirmEmail;
use App\Models\SiteInvite;
use App\Models\User;
use App\Support\CurrentSite;
use App\Support\Dashboard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

/**
 * Signing up for TuxCMS Cloud. A new account confirms its email before it
 * can make a site. One that signs up from an invitation has already shown it
 * reads that inbox, so it joins the site at once.
 */
class SignUpController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', Password::min(8)],
            'invite' => ['nullable', 'string', 'max:255'],
        ], ['email.unique' => 'This email already has an account. Sign in instead.']);

        $invite = SiteInvite::findByToken($data['invite'] ?? null);
        $invited = $invite && strcasecmp($invite->email, $data['email']) === 0;

        $user = User::create([
            'name' => $data['name'],
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($data['password']),
        ]);

        if ($invited) {
            InviteController::join($user, $invite);
            app(CurrentSite::class)->set($invite->site_id);
        } else {
            Mail::to($user)->send(new ConfirmEmail($user));
        }

        return response()->json([
            'data' => UserResource::own($user->fresh()),
            'token' => $user->createToken('auth_token')->plainTextToken,
        ], 201);
    }

    /** The link in the email. Opens the dashboard either way. */
    public function verify(User $user, string $hash): RedirectResponse
    {
        if (hash_equals(sha1(strtolower($user->email)), $hash) && $user->email_verified_at === null) {
            $user->forceFill(['email_verified_at' => now()])->save();
        }

        return redirect()->away(Dashboard::url('/dashboard'));
    }

    public function resend(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->email_verified_at === null) {
            Mail::to($user)->send(new ConfirmEmail($user));
        }

        return response()->json(['message' => 'Sent. Check your inbox.']);
    }
}
