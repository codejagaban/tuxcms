<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\WaitlistSignup;
use App\Support\FormReply;
use App\Support\SpamFilter;
use App\Support\Waitlist;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * The waitlist: its form on the site, and the list in the dashboard with
 * its export. See App\Support\Waitlist.
 */
class WaitlistController extends Controller
{
    /**
     * Put an address on the list. The form needs an email and nothing else;
     * it may ask for a name. Like the other forms it may post over fetch, for
     * a JSON answer, or as a plain HTML form, which goes back to its page (or
     * its `redirect` path) with `?sent=1`.
     *
     * An address already on the list gets the same thanks and no second
     * place, so the answer never says who has joined.
     */
    public function store(Request $request): JsonResponse|RedirectResponse
    {
        abort_unless(Waitlist::open(), 404);

        $plain = (bool) $request->attributes->get('plain_form');

        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email:rfc', 'max:255'],
            'name' => ['nullable', 'string', 'max:255'],
            // Honeypots: people never see them, bots fill them in.
            'website' => ['nullable', 'max:0'],
            'botcheck' => ['nullable', 'max:0'],
            // Signed proof of when the form page was opened.
            'form_token' => ['nullable'],
            'redirect' => ['nullable', 'string', 'max:500'],
        ]);

        if ($plain && $validator->fails()) {
            return redirect()->to(FormReply::backTo($request, null, sent: 0), 303);
        }

        $validated = $validator->validate();

        $check = SpamFilter::judge([$validated['name'] ?? null], $validated['form_token'] ?? null);
        $held = $check['verdict'] === SpamFilter::SPAM ? $check['reason'] : null;

        $signup = WaitlistSignup::firstOrNew(['email' => strtolower(trim($validated['email']))]);

        if (! $signup->exists) {
            // Junk is kept, off the list, so a wrong call can be put right.
            $signup->fill([
                'name' => $validated['name'] ?? null,
                'source' => $this->source($request),
                'spam_reason' => $held,
            ])->save();
        } elseif ($signup->spam_reason && ! $held) {
            // Held before, and now sent the way a person sends it.
            $signup->update(['spam_reason' => null, 'name' => $signup->name ?: ($validated['name'] ?? null)]);
        }

        return $plain
            ? redirect()->to(FormReply::backTo($request, $validated['redirect'] ?? null), 303)
            : response()->json(['message' => 'Thank you. You are on the list.'], 201);
    }

    /** The path of the page the form was on, when it is one of this site's. */
    private function source(Request $request): ?string
    {
        $page = parse_url((string) $request->headers->get('referer')) ?: [];

        return ($page['host'] ?? null) === $request->getHost()
            ? substr($page['path'] ?? '/', 0, 255)
            : null;
    }

    public function index(Request $request): JsonResponse
    {
        $search = trim((string) $request->input('q'));

        $signups = WaitlistSignup::query()
            ->when($request->boolean('held'), fn ($q) => $q->held(), fn ($q) => $q->joined())
            ->when($search !== '', fn ($q) => $q->where(fn ($q) => $q
                ->where('email', 'like', '%'.addcslashes($search, '%_\\').'%')
                ->orWhere('name', 'like', '%'.addcslashes($search, '%_\\').'%')))
            ->latest()->latest('id')
            ->paginate(min(max($request->integer('per_page', 25), 1), 100));

        return response()->json([
            'data' => collect($signups->items())->map(fn (WaitlistSignup $signup) => [
                'id' => $signup->id,
                'email' => $signup->email,
                'name' => $signup->name,
                'source' => $signup->source,
                'spam_reason' => $signup->spam_reason,
                'created_at' => $signup->created_at,
            ]),
            'meta' => [
                'current_page' => $signups->currentPage(),
                'last_page' => $signups->lastPage(),
                'total' => $signups->total(),
                // Whatever the search: how many are on the list, how many held.
                'joined' => WaitlistSignup::joined()->count(),
                'held' => WaitlistSignup::held()->count(),
            ],
        ]);
    }

    /**
     * The whole list as a CSV file, oldest first, the way they joined. What
     * the spam filter holds is left out.
     */
    public function export(): StreamedResponse
    {
        $name = 'waitlist-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () {
            $out = fopen('php://output', 'w');
            // So a spreadsheet reads accented names as they were typed.
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Email', 'Name', 'Joined', 'Page'], escape: '');

            WaitlistSignup::joined()->orderBy('id')->chunk(500, function ($signups) use ($out) {
                foreach ($signups as $signup) {
                    fputcsv($out, array_map(self::cell(...), [
                        $signup->email,
                        $signup->name,
                        $signup->created_at?->toDateTimeString(),
                        $signup->source,
                    ]), escape: '');
                }
            });

            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store']);
    }

    /**
     * A value a stranger typed, made safe to open in a spreadsheet: one that
     * starts like a formula is kept as text.
     */
    private static function cell(?string $value): string
    {
        $value = (string) $value;

        return preg_match('/^[=+\-@\t\r]/', $value) ? "'".$value : $value;
    }

    /** Held by mistake: put it on the list after all. */
    public function release(WaitlistSignup $signup): JsonResponse
    {
        abort_unless($signup->spam_reason !== null, 422, 'This address is not being held.');

        $signup->update(['spam_reason' => null]);

        return response()->json(['message' => 'Added to the list.']);
    }

    public function destroy(WaitlistSignup $signup): JsonResponse
    {
        $signup->delete();

        return response()->json(['message' => 'Removed.']);
    }

    /** Remove the addresses ticked in the dashboard, a page or so at a time. */
    public function destroyMany(Request $request): JsonResponse
    {
        $ids = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer', 'distinct'],
        ])['ids'];

        $deleted = WaitlistSignup::whereIn('id', $ids)->delete();

        return response()->json([
            'deleted' => $deleted,
            'message' => $deleted === 1 ? 'Removed 1 address.' : "Removed {$deleted} addresses.",
        ]);
    }

    /** Remove everything the spam filter is holding, without waiting for it to expire. */
    public function destroyHeld(): JsonResponse
    {
        $deleted = WaitlistSignup::held()->delete();

        return response()->json([
            'deleted' => $deleted,
            'message' => $deleted === 1 ? 'Removed 1 held address.' : "Removed {$deleted} held addresses.",
        ]);
    }
}
