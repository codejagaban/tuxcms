<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\WaitlistSignup;
use App\Support\Waitlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * How many enquiries, applications and waitlist sign-ups have arrived since
 * the signed-in person last opened each screen. Anything held as spam is
 * left out of the counts.
 */
class InboxController extends Controller
{
    public const BOXES = ['enquiries', 'applications', 'waitlist'];

    public function counts(Request $request): JsonResponse
    {
        $user = $request->user();
        $seen = DB::table('inbox_views')->where('user_id', $user->id)->pluck('seen_at', 'box');
        // Someone who has never opened a screen counts from when they joined.
        $since = fn (string $box) => $seen[$box] ?? $user->created_at;

        $counts = [
            'enquiries' => Enquiry::whereNull('spam_reason')->where('created_at', '>', $since('enquiries'))->count(),
            'applications' => JobApplication::whereNull('spam_reason')->where('created_at', '>', $since('applications'))->count(),
        ];
        if (Waitlist::shown()) {
            $counts['waitlist'] = WaitlistSignup::joined()->where('created_at', '>', $since('waitlist'))->count();
        }

        return response()->json(['data' => $counts]);
    }

    public function seen(Request $request, string $box): JsonResponse
    {
        DB::table('inbox_views')->updateOrInsert(
            ['user_id' => $request->user()->id, 'box' => $box],
            ['seen_at' => now()],
        );

        return response()->json(['data' => [$box => 0]]);
    }
}
