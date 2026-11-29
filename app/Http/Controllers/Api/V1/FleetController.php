<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Support\Fleet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * What an install tells the control panel, and how the overall admin comes in
 * from the panel without a password. The first two are reached only through
 * VerifyFleetSignature; see App\Support\Fleet.
 */
class FleetController extends Controller
{
    public function status(): JsonResponse
    {
        return response()->json(['data' => Fleet::status()]);
    }

    public function entry(): JsonResponse
    {
        $entry = Fleet::entry();

        abort_unless($entry, 409, 'This install has no overall admin set.');

        return response()->json(['data' => ['url' => $entry['url'], 'created_owner' => $entry['created']]]);
    }

    /** The panel asks for an update; the site's cron carries it out. */
    public function update(\App\Services\Fleet\Updater $updater): JsonResponse
    {
        $updater->request();

        return response()->json(['data' => $updater->state()], 202);
    }

    /** The dashboard spends the one-time code from the panel for a session. */
    public function enter(Request $request): JsonResponse
    {
        $request->validate(['code' => ['required', 'string', 'max:100']]);

        $user = Fleet::redeem($request->string('code'));

        if (! $user) {
            return response()->json(['message' => 'That sign-in link has expired. Open the site again from the panel.'], 401);
        }

        return response()->json([
            'data' => new UserResource($user),
            'token' => $user->createToken('fleet_entry')->plainTextToken,
            'message' => 'Signed in from the control panel',
        ]);
    }
}
