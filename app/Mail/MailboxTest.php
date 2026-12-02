<?php

namespace App\Mail;

use App\Support\Site;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;

/** The short email Settings sends to prove the site can send its form emails. */
class MailboxTest extends Mailable
{
    public function envelope(): Envelope
    {
        return new Envelope(from: Site::mailFrom(), subject: 'Test email from '.Site::name());
    }

    public function content(): Content
    {
        $name = e(Site::name());

        return new Content(htmlString: "<p>This is a test email from the {$name} website.</p><p>If you can read this, the website can send its form emails.</p>");
    }
}
