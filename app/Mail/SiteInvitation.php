<?php

namespace App\Mail;

use App\Models\SiteInvite;
use App\Support\Dashboard;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** An invitation to join a site in TuxCMS Cloud. */
class SiteInvitation extends Mailable
{
    public function __construct(public SiteInvite $invite, public string $token, public string $siteName, public ?string $inviter) {}

    public function envelope(): Envelope
    {
        return new Envelope(subject: "Join {$this->siteName} on TuxCMS");
    }

    public function content(): Content
    {
        $site = e($this->siteName);
        $who = $this->inviter ? e($this->inviter).' has invited you' : 'You have been invited';
        $role = e($this->invite->role);
        $link = e(Dashboard::url('/invite#token='.$this->token));

        return new Content(htmlString: "<p>{$who} to work on {$site} as {$role}.</p><p><a href=\"{$link}\">Accept the invitation</a></p><p>The link works for ".SiteInvite::DAYS.' days. If you were not expecting this, you can ignore it.</p>');
    }
}
