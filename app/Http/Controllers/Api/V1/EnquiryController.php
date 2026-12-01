<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Mail\EnquiryReceived;
use App\Models\Enquiry;
use App\Models\Setting;
use App\Support\EnquiryKinds;
use App\Support\SpamFilter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class EnquiryController extends Controller
{
    /** Form fields the inbox reads itself; every other field is kept as a detail. */
    private const OWN_FIELDS = [
        'type', 'name', 'organisation', 'email', 'phone', 'message', 'consent', 'details',
        'website', 'form_token', 'redirect',
        // What a form written for Web3Forms carries besides its fields.
        'access_key', 'subject', 'from_name', 'botcheck', 'replyto', 'redirect_url',
    ];

    /** Other names forms give the fields the inbox has columns for. */
    private const ALIASES = [
        'name' => ['full_name', 'your_name'],
        'email' => ['email_address', 'your_email', 'e_mail'],
        'phone' => ['phone_number', 'telephone', 'tel', 'mobile'],
        'message' => ['your_message', 'comments', 'enquiry', 'inquiry'],
        'organisation' => ['company', 'organization', 'business'],
    ];

    /**
     * Take a message from any of the site's forms into the inbox.
     *
     * A form may ask whatever it likes: name, email and message have their
     * own columns, and any other field is kept with the message as a detail,
     * so a form needs no change here to add a question. It may post over
     * fetch, for a JSON answer, or as a plain HTML form, which is sent back
     * to the page it came from (or to its `redirect` path) with `?sent=1`.
     */
    public function store(Request $request): JsonResponse|RedirectResponse
    {
        $this->readAliases($request);
        $request->merge([
            'type' => $request->input('type') ?: 'contact',
            'details' => array_merge($this->otherFields($request), (array) $request->input('details', [])),
        ]);

        $plain = (bool) $request->attributes->get('plain_form');

        $validator = Validator::make($request->all(), [
            'type' => ['required', Rule::in(array_keys(EnquiryKinds::declared()))],
            'name' => ['required', 'string', 'max:255'],
            'organisation' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'email:rfc', 'max:255'],
            'phone' => ['nullable', 'string', 'max:50'],
            'message' => ['nullable', 'string', 'max:10000'],
            'consent' => ['accepted'],
            // Free-form but bounded: short scalar values or flat lists.
            'details' => ['nullable', 'array', 'max:20'],
            'details.*' => ['nullable'],
            // Honeypots: people never see them, bots fill them in.
            'website' => ['nullable', 'max:0'],
            'botcheck' => ['nullable', 'max:0'],
            // Signed proof of when the form page was opened.
            'form_token' => ['nullable'],
            'redirect' => ['nullable', 'string', 'max:500'],
        ]);

        // A plain form with something missing goes back to its page; the
        // browser's own checks catch nearly all of that first.
        if ($plain && $validator->fails()) {
            return redirect()->to($this->backTo($request, null, sent: 0), 303);
        }

        $validated = $validator->validate();

        $details = $this->cleanDetails($validated['details'] ?? []);

        $check = SpamFilter::judge(
            [$validated['message'] ?? null, $validated['organisation'] ?? null, $validated['name'], ...$this->detailText($details)],
            $validated['form_token'] ?? null
        );

        $enquiry = Enquiry::create([
            'type' => $validated['type'],
            'name' => $validated['name'],
            'organisation' => $validated['organisation'] ?? null,
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'message' => $validated['message'] ?? null,
            'details' => $details,
        ]);

        // The same long message arriving again is a mass mailing, not a person.
        $message = trim((string) $enquiry->message);
        if ($check['verdict'] !== SpamFilter::SPAM && mb_strlen($message) >= 80
            && Enquiry::where('id', '!=', $enquiry->id)->where('message', $enquiry->message)->exists()) {
            $check = ['verdict' => SpamFilter::SPAM, 'reason' => 'Same message received before'];
        }

        // Keep the reason so a wrong call can be spotted in the dashboard.
        if ($check['reason']) {
            $enquiry->update(['spam_reason' => $check['reason']]);
        }

        // Junk is kept in the dashboard but never reaches an inbox. The
        // sender gets the usual reply, so they learn nothing from it.
        // Uncertain cases carry on and are emailed as normal.
        if ($check['verdict'] === SpamFilter::SPAM) {
            $enquiry->update(['delivery_status' => 'spam']);
        } else {
            $this->deliver($enquiry);
        }

        return $plain
            ? redirect()->to($this->backTo($request, $validated['redirect'] ?? null), 303)
            : $this->thanks($enquiry);
    }

    /**
     * Fill the inbox's own fields from what a form calls them, so "Name",
     * "Email Address" and "Phone Number" land in their columns. The name a
     * field was sent under is then left out of the details.
     */
    private function readAliases(Request $request): void
    {
        $found = [];

        foreach ($request->all() as $sent => $value) {
            $key = self::fieldKey((string) $sent);
            foreach (self::ALIASES as $own => $others) {
                if (($key === $own || in_array($key, $others, true)) && $sent !== $own && is_scalar($value)) {
                    $found[$own] ??= $value;
                    $request->offsetUnset($sent);
                }
            }
        }

        $request->merge(array_filter($found, fn ($value, $own) => blank($request->input($own)), ARRAY_FILTER_USE_BOTH));
    }

    /** "Phone Number" and "phone-number" both become phone_number. */
    private static function fieldKey(string $name): string
    {
        $key = preg_replace('/[\s-]+/', '_', strtolower(trim($name)));

        return substr(trim(preg_replace('/[^a-z0-9_]/', '', $key), '_'), 0, 40);
    }

    /**
     * The fields a form sent that the inbox has no column for: plain values
     * and flat lists, not files.
     *
     * @return array<string, mixed>
     */
    private function otherFields(Request $request): array
    {
        return collect($request->except(self::OWN_FIELDS))
            ->filter(fn ($value) => is_scalar($value) || is_array($value))
            ->all();
    }

    /** @return array<int, string> */
    private function detailText(array $details): array
    {
        return collect($details)->flatten()->map(fn ($value) => (string) $value)->all();
    }

    /**
     * Where a plain form post goes once it is in: the form's own `redirect`
     * path, else the page it was sent from, marked as sent. Only ever this
     * site, so the form cannot be used to send people elsewhere. `sent=0`
     * says it did not go.
     */
    private function backTo(Request $request, ?string $redirect, int $sent = 1): string
    {
        if ($sent && $redirect && preg_match('#^/(?![/\\\\])#', $redirect)) {
            return $redirect;
        }

        $page = parse_url((string) $request->headers->get('referer')) ?: [];
        if (($page['host'] ?? null) !== $request->getHost()) {
            return '/?sent='.$sent;
        }

        parse_str($page['query'] ?? '', $query);

        return ($page['path'] ?? '/').'?'.http_build_query(['sent' => $sent] + $query)
            .(isset($page['fragment']) ? '#'.$page['fragment'] : '');
    }

    /** Send a held enquiry on to the business after all. */
    public function release(Enquiry $enquiry): JsonResponse
    {
        abort_unless($enquiry->delivery_status === 'spam', 422, 'This enquiry is not being held.');

        $enquiry->update(['spam_reason' => null]);
        $this->deliver($enquiry);

        return response()->json([
            'delivery_status' => $enquiry->delivery_status,
            'message' => $enquiry->delivery_status === 'sent'
                ? 'Sent to the inbox.'
                : 'Marked as not spam, but the email could not be sent.',
        ]);
    }

    /** Delete one enquiry for good: spam, or anything else not worth keeping. */
    public function destroy(Enquiry $enquiry): JsonResponse
    {
        $enquiry->delete();

        return response()->json(['message' => 'Deleted.']);
    }

    /** Delete the enquiries ticked in the dashboard, at most a page or so at a time. */
    public function destroyMany(Request $request): JsonResponse
    {
        $ids = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer', 'distinct'],
        ])['ids'];

        $deleted = Enquiry::whereIn('id', $ids)->delete();

        return response()->json([
            'deleted' => $deleted,
            'message' => $deleted === 1 ? 'Deleted 1 enquiry.' : "Deleted {$deleted} enquiries.",
        ]);
    }

    /** Delete everything the spam filter is holding, without waiting for it to expire. */
    public function destroyHeld(): JsonResponse
    {
        $deleted = Enquiry::where('delivery_status', 'spam')->delete();

        return response()->json([
            'deleted' => $deleted,
            'message' => $deleted === 1 ? 'Deleted 1 held enquiry.' : "Deleted {$deleted} held enquiries.",
        ]);
    }

    /**
     * Email the enquiry to the business. It is already stored, so a mail
     * failure loses nothing: the dashboard shows it either way, flagged as
     * undelivered.
     */
    private function deliver(Enquiry $enquiry): void
    {
        // Each form can have its own inbox; without one it falls back to the
        // general enquiry address, then the public contact email.
        $recipient = Setting::getString('enquiry_email_'.$enquiry->type)
            ?: Setting::getString('enquiry_email')
            ?: Setting::getString('contact_email');

        try {
            if (! $recipient) {
                throw new \RuntimeException('No enquiry recipient is configured.');
            }

            Mail::to($recipient)->send(new EnquiryReceived($enquiry));
            $enquiry->update(['delivery_status' => 'sent', 'emailed_at' => now()]);
        } catch (\Throwable $error) {
            $enquiry->update(['delivery_status' => 'failed']);
            Log::error('Enquiry email failed', ['enquiry_id' => $enquiry->id, 'error' => $error->getMessage()]);
        }
    }

    private function thanks(Enquiry $enquiry): JsonResponse
    {
        return response()->json([
            'message' => 'Thank you. We have your details and will be in touch shortly.',
            'reference' => $enquiry->id,
        ], 201);
    }

    public function index(Request $request): JsonResponse
    {
        $enquiries = Enquiry::query()
            ->when($request->filled('type'), fn ($q) => $q->where('type', $request->string('type')))
            ->when($request->boolean('held'), fn ($q) => $q->where('delivery_status', 'spam'))
            ->latest()
            ->paginate(min(max($request->integer('per_page', 20), 1), 100));

        return response()->json([
            'data' => collect($enquiries->items())->map(fn (Enquiry $enquiry) => [
                'id' => $enquiry->id,
                'type' => $enquiry->type,
                'type_label' => $enquiry->typeLabel(),
                'name' => $enquiry->name,
                'organisation' => $enquiry->organisation,
                'email' => $enquiry->email,
                'phone' => $enquiry->phone,
                'message' => $enquiry->message,
                'details' => $enquiry->details ?? [],
                'delivery_status' => $enquiry->delivery_status,
                'spam_reason' => $enquiry->spam_reason,
                'created_at' => $enquiry->created_at,
            ]),
            'meta' => [
                'current_page' => $enquiries->currentPage(),
                'last_page' => $enquiries->lastPage(),
                'total' => $enquiries->total(),
                // How many the spam filter is holding, whatever the filter.
                'held' => Enquiry::where('delivery_status', 'spam')->count(),
                // The tabs: the kinds this site's forms send.
                'kinds' => $this->kindList(),
            ],
        ]);
    }

    /** Keep only short scalars and flat lists of them. */
    private function cleanDetails(array $details): array
    {
        $clean = [];

        foreach ($details as $key => $value) {
            $key = self::fieldKey((string) $key);

            if ($key === '') {
                continue;
            }

            if (is_array($value)) {
                $value = array_values(array_filter(
                    array_map(fn ($item) => is_scalar($item) ? substr(trim((string) $item), 0, 200) : null, array_slice($value, 0, 60)),
                    fn ($item) => $item !== null && $item !== ''
                ));
            } elseif (is_scalar($value)) {
                $value = substr(trim((string) $value), 0, 500);
            } else {
                continue;
            }

            if ($value !== '' && $value !== []) {
                $clean[$key] = $value;
            }
        }

        return $clean;
    }

    /** The kinds of enquiry this site takes, for the inbox's tabs and Settings. */
    public function kinds(): JsonResponse
    {
        return response()->json(['data' => $this->kindList()]);
    }

    /** @return array<int, array{value: string, label: string, plural: string, setting: string}> */
    private function kindList(): array
    {
        return collect(EnquiryKinds::shown())->map(fn (array $kind, string $value) => [
            'value' => $value,
            'label' => $kind['label'],
            'plural' => $kind['plural'],
            // Where a different notification address for this kind is kept.
            'setting' => 'enquiry_email_'.$value,
        ])->values()->all();
    }
}
