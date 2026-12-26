<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Mail\MailboxTest;
use App\Models\MailSetting;
use App\Support\CurrentSite;
use App\Support\OutgoingMail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * The mailbox the site sends its form emails through, set by an admin in
 * Settings. The password goes in and is never sent back out.
 */
class MailSettingController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->state()]);
    }

    public function update(Request $request): JsonResponse
    {
        $existing = MailSetting::current();

        $validated = $request->validate([
            'host' => ['required', 'string', 'max:255', 'regex:/^[A-Za-z0-9.-]+$/'],
            'port' => ['required', 'integer', 'between:1,65535'],
            'security' => ['required', Rule::in(MailSetting::SECURITY)],
            'username' => ['required', 'string', 'max:255'],
            // Blank keeps the saved one, so the screen never needs to hold it.
            'password' => [$existing ? 'nullable' : 'required', 'string', 'max:255'],
            'from_address' => ['nullable', 'email', 'max:255'],
        ], [
            'host.regex' => 'The mail server is a name such as smtp.gmail.com.',
            'password.required' => 'Enter the mailbox password.',
        ]);

        if (CurrentSite::cloud() && ($refusal = self::refusedInCloud($validated['host'], (int) $validated['port']))) {
            throw ValidationException::withMessages($refusal);
        }

        if (blank($validated['password'] ?? null)) {
            unset($validated['password']);
        } else {
            // App passwords are often shown in groups of four with spaces.
            $validated['password'] = preg_replace('/\s+/', '', $validated['password']);
        }

        $existing ? $existing->update($validated) : MailSetting::create($validated);

        return response()->json(['data' => $this->state(), 'message' => 'Email sending saved.']);
    }

    /** Stop sending through the saved mailbox. */
    public function destroy(): JsonResponse
    {
        MailSetting::query()->delete();

        return response()->json(['data' => $this->state(), 'message' => 'The mailbox is removed.']);
    }

    /** Send a short email to the person asking, through whatever the site sends with now. */
    public function test(Request $request): JsonResponse
    {
        if (! OutgoingMail::sends()) {
            return response()->json(['message' => 'This site is not set up to send email yet. Save a mailbox first.'], 422);
        }

        $to = $request->user()->email;

        try {
            Mail::purge(OutgoingMail::MAILER);
            OutgoingMail::apply();
            OutgoingMail::mailer()->to($to)->send(new MailboxTest);
        } catch (Throwable $error) {
            return response()->json(['message' => self::reason($error)], 422);
        }

        return response()->json(['message' => "Test email sent to {$to}."]);
    }

    /**
     * TuxCMS Cloud connects to the mail server from a machine it shares with
     * other sites, so it only reaches public mail servers on the mail ports.
     *
     * @return array<string, string>|null
     */
    private static function refusedInCloud(string $host, int $port): ?array
    {
        if (! in_array($port, [465, 587], true)) {
            return ['port' => 'Use port 465 or 587.'];
        }

        $addresses = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
        if ($addresses === []) {
            return ['host' => 'That mail server could not be found. Check its name.'];
        }

        foreach ($addresses as $address) {
            if (! filter_var($address, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
                return ['host' => 'That mail server cannot be used here.'];
            }
        }

        return null;
    }

    /** @return array<string, mixed> */
    private function state(): array
    {
        $mailbox = OutgoingMail::mailbox();
        $server = config('mail.mailers.'.config('mail.default'), []);

        return [
            'mailbox' => $mailbox ? [
                'host' => $mailbox->host,
                'port' => $mailbox->port,
                'security' => $mailbox->security,
                'username' => $mailbox->username,
                'from_address' => $mailbox->from_address,
                'has_password' => true,
            ] : null,
            // What the site does without a saved mailbox.
            'server' => $mailbox ? null : [
                'sends' => OutgoingMail::sends(),
                'host' => ($server['transport'] ?? null) === 'smtp' ? ($server['host'] ?? null) : null,
            ],
        ];
    }

    /** A plain reason for a failed test, without the server's whole reply. */
    private static function reason(Throwable $error): string
    {
        $message = $error->getMessage();

        return match (true) {
            str_contains($message, '535') || str_contains(strtolower($message), 'authenticate') => 'The mail server did not accept the mailbox or password. For Google, use an app password, not the normal one.',
            str_contains($message, 'Connection could not be established') || str_contains(strtolower($message), 'timed out') => 'Could not reach the mail server. Check its name, port and security.',
            str_contains($message, '550') => 'The mail server refused to send it. It may only send from the mailbox that logs in.',
            default => 'The email could not be sent: '.mb_strimwidth($message, 0, 200, '…'),
        };
    }
}
