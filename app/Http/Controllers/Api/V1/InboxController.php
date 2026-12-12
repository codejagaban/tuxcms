<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\WaitlistSignup;
use App\Support\InboxReads;
use App\Support\Waitlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The sidebar's counts: the enquiries and applications the signed-in person
 * has not read, and the waitlist sign-ups since they last opened that screen.
 * Anything held as spam is left out of the counts.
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
            'enquiries' => InboxReads::unread(Enquiry::whereNull('spam_reason'), $user, 'enquiries')->count(),
            'applications' => InboxReads::unread(JobApplication::whereNull('spam_reason'), $user, 'applications')->count(),
        ];
        if (Waitlist::shown()) {
            $counts['waitlist'] = WaitlistSignup::joined()->where('created_at', '>', $since('waitlist'))->count();
        }

        return response()->json(['data' => $counts]);
    }

    /**
     * The waitlist screen was opened, or, for enquiries and applications,
     * everything in them so far is to count as read.
     */
    public function seen(Request $request, string $box): JsonResponse
    {
        if (in_array($box, InboxReads::BOXES, true)) {
            InboxReads::markAllRead($request->user(), $box);
        } else {
            DB::table('inbox_views')->updateOrInsert(
                ['user_id' => $request->user()->id, 'box' => $box],
                ['seen_at' => now()],
            );
        }

        return response()->json(['data' => [$box => 0]]);
    }

    /** One enquiry or application was opened, or marked unread again. */
    public function read(Request $request, string $box, int $id): JsonResponse
    {
        abort_unless(in_array($box, InboxReads::BOXES, true), 404);

        $request->isMethod('delete')
            ? InboxReads::markUnread($request->user(), $box, $id)
            : InboxReads::markRead($request->user(), $box, $id);

        return response()->json(['data' => ['id' => $id, 'unread' => $request->isMethod('delete')]]);
    }
}
