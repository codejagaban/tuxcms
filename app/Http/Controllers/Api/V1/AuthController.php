<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Middleware\ChooseSite;
use App\Http\Requests\LoginRequest;
use App\Http\Resources\UserResource;
use App\Models\User;
use App\Support\CurrentSite;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;

/**
 * There is deliberately no public registration. This CMS runs one install per
 * website with a small, known set of editors — accounts are created with
 * `php artisan user:create`.
 */
class AuthController extends Controller
{
    /** Failed sign-ins allowed for one account from one connection before a wait. */
    private const ATTEMPTS = 5;

    /** How long that wait lasts, in seconds. */
    private const LOCKOUT = 60;

    public function login(LoginRequest $request): JsonResponse
    {
        // Counted per account and connection, so one person's typos never
        // lock out a colleague on the same office connection. The route's own
        // limit, per connection, still stops guessing across many accounts.
        $key = 'login:'.sha1($request->email.'|'.$request->ip());

        if (RateLimiter::tooManyAttempts($key, self::ATTEMPTS)) {
            $seconds = RateLimiter::availableIn($key);

            return response()->json([
                'message' => "Too many sign-in attempts. Try again in {$seconds} ".($seconds === 1 ? 'second' : 'seconds').'.',
            ], 429)->header('Retry-After', (string) $seconds);
        }

        $user = User::whereRaw('lower(email) = ?', [$request->email])->first();

        // A password is checked either way, so how long the answer takes says
        // nothing about whether the email has an account.
        $valid = Hash::check($request->password, $user?->password ?? self::dummyHash());

        if (! $user || ! $valid) {
            RateLimiter::hit($key, self::LOCKOUT);

            return response()->json([
                'message' => 'The email or password is not correct.',
            ], 401);
        }

        RateLimiter::clear($key);

        $token = $user->createToken('auth_token')->plainTextToken;

        // In the cloud, answer for the site the person will work on, as
        // every request after this one does.
        if (CurrentSite::cloud() && ($site = ChooseSite::siteOf($user)) !== null) {
            app(CurrentSite::class)->set($site);
        }

        return response()->json([
            'data' => UserResource::own($user),
            'token' => $token,
            'message' => 'Login successful',
        ]);
    }

    /** A hash of nothing anyone knows, made once, to check against when there is no account. */
    private static function dummyHash(): string
    {
        static $hash;

        return $hash ??= Hash::make(bin2hex(random_bytes(16)));
    }

    public function logout(): JsonResponse
    {
        auth()->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logged out successfully',
        ]);
    }

    public function me(): JsonResponse
    {
        return response()->json([
            'data' => UserResource::own(auth()->user()),
        ]);
    }
}
