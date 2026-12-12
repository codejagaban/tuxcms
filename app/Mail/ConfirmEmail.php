<?php

namespace App\Mail;

use App\Models\User;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Support\Facades\URL;

/** The link that confirms a new TuxCMS Cloud account's email address. */
class ConfirmEmail extends Mailable
{
    /** How long the link works, in hours. */
    public const HOURS = 24;

    public function __construct(public User $user) {}

    public static function link(User $user): string
    {
        return URL::temporarySignedRoute('cloud.verify', now()->addHours(self::HOURS), [
            'user' => $user->id,
            'hash' => sha1(strtolower($user->email)),
        ]);
    }

    public function envelope(): Envelope
    {
        return new Envelope(subject: 'Confirm your email for TuxCMS');
    }

    public function content(): Content
    {
        $name = e($this->user->name);
        $link = e(self::link($this->user));

        return new Content(htmlString: "<p>Hello {$name},</p><p>Confirm your email to start using TuxCMS:</p><p><a href=\"{$link}\">Confirm my email</a></p><p>The link works for ".self::HOURS.' hours. If you did not sign up, you can ignore this email.</p>');
    }
}
