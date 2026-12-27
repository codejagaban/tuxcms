<?php

namespace App\Mail;

use App\Models\Enquiry;
use App\Support\Dashboard;
use App\Support\MailText;
use App\Support\Site;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class EnquiryReceived extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public Enquiry $enquiry)
    {
    }

    public function envelope(): Envelope
    {
        $from = $this->enquiry->organisation ?: $this->enquiry->name;

        return new Envelope(
            from: Site::mailFrom($this->enquiry->name),
            replyTo: [$this->enquiry->email],
            subject: $this->enquiry->typeLabel().': '.$from,
        );
    }

    public function content(): Content
    {
        $enquiry = $this->enquiry;
        $rows = array_filter([
            'Name' => [$enquiry->name, null],
            'Organisation' => $enquiry->organisation ? [$enquiry->organisation, null] : null,
            'Email' => [$enquiry->email, 'mailto:'.$enquiry->email],
            'Phone' => $enquiry->phone ? [$enquiry->phone, MailText::phoneLink($enquiry->phone)] : null,
        ]);
        foreach ($enquiry->details ?? [] as $key => $value) {
            // A question of the form's own never takes the place of the sender's.
            $label = MailText::label((string) $key);
            $rows[isset($rows[$label]) ? $label.' (form)' : $label] = [MailText::value($value), null];
        }

        return new Content(view: 'mail.layout', text: 'mail.text', with: [
            'heading' => $enquiry->typeLabel().' from '.$enquiry->name,
            'preview' => $enquiry->message ?: collect($rows)->skip(1)->map(fn ($row) => $row[0])->implode(', '),
            'name' => $enquiry->name,
            'written' => $enquiry->message,
            'rows' => $rows,
            'reply' => MailText::replyLink($enquiry->email, $enquiry->typeLabel()),
            'inbox' => Dashboard::url('/dashboard/enquiries'),
        ]);
    }
}
