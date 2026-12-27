<?php

namespace App\Mail;

use App\Models\JobApplication;
use App\Support\Dashboard;
use App\Support\MailText;
use App\Support\Site;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class JobApplicationReceived extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(public JobApplication $application)
    {
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            from: Site::mailFrom($this->application->name),
            replyTo: [$this->application->email],
            subject: 'Application: '.$this->application->jobPost->title.' - '.$this->application->name,
        );
    }

    public function content(): Content
    {
        $application = $this->application;
        $job = $application->jobPost->title;

        return new Content(view: 'mail.layout', text: 'mail.text', with: [
            'heading' => $application->name.' applied for '.$job,
            'preview' => $application->cover_letter,
            'name' => $application->name,
            'written' => $application->cover_letter,
            'writtenLabel' => 'Cover letter',
            'rows' => array_filter([
                'Name' => [$application->name, null],
                'Email' => [$application->email, 'mailto:'.$application->email],
                'Phone' => $application->phone ? [$application->phone, MailText::phoneLink($application->phone)] : null,
            ]),
            'note' => 'Their CV is attached to this email.',
            'reply' => MailText::replyLink($application->email, 'Your application: '.$job),
            'inbox' => Dashboard::url('/dashboard/applications'),
        ]);
    }

    public function attachments(): array
    {
        return [Attachment::fromStorageDisk('local', $this->application->cv_path)->as($this->application->cv_name)];
    }
}
