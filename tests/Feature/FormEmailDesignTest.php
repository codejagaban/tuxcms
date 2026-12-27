<?php

namespace Tests\Feature;

use App\Mail\EnquiryReceived;
use App\Mail\JobApplicationReceived;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\JobPost;
use App\Support\MailText;
use Tests\TestCase;

class FormEmailDesignTest extends TestCase
{
    private function enquiry(array $with = []): Enquiry
    {
        return new Enquiry(array_merge([
            'type' => 'contact', 'name' => 'Pat Manager', 'email' => 'pat@example.com', 'phone' => '+44 (0)1432 567890',
            'message' => "Two bedrooms.\nPlease bring a ladder.",
            'details' => ['Service' => 'Regular house cleaning', 'Preferred date' => '2026-12-30', 'Preferred time' => '20:00', 'extra_rooms' => ['Loft', 'Garage']],
        ], $with));
    }

    public function test_an_enquiry_reads_clearly_and_can_be_answered(): void
    {
        $mail = new EnquiryReceived($this->enquiry());

        $mail->assertSeeInHtml('Enquiry from Pat Manager');
        $mail->assertSeeInHtml('Two bedrooms.<br />', false);
        $mail->assertSeeInHtml('Wednesday 30 December 2026');
        $mail->assertSeeInHtml('Loft, Garage');
        $mail->assertSeeInHtml('Extra rooms');
        $mail->assertSeeInHtml('href="tel:+441432567890"', false);
        $mail->assertSeeInHtml('mailto:pat@example.com?subject=Re%3A%20Enquiry', false);
        $mail->assertSeeInText('Preferred date: Wednesday 30 December 2026');
    }

    public function test_what_a_visitor_types_is_never_markup_and_cannot_pose_as_the_senders_email(): void
    {
        $mail = new EnquiryReceived($this->enquiry([
            'name' => '<b>Eve</b>', 'message' => '<script>alert(1)</script>', 'details' => ['Email' => 'someone@else.test', '<i>x</i>' => '<img src=x>'],
        ]));

        foreach (['<b>Eve', '<script>', '<i>x', '<img'] as $markup) {
            $mail->assertDontSeeInHtml($markup, false);
        }
        $mail->assertSeeInHtml('mailto:pat@example.com', false);
        $mail->assertSeeInHtml('Email (form)');
    }

    public function test_an_enquiry_with_only_a_name_and_email_still_makes_an_email(): void
    {
        $mail = new EnquiryReceived($this->enquiry(['message' => null, 'phone' => null, 'details' => null]));

        $mail->assertSeeInHtml('Reply to Pat Manager');
        $mail->assertDontSeeInHtml('Phone');
    }

    public function test_an_application_names_the_job_and_the_cv(): void
    {
        $application = new JobApplication(['name' => 'Jane Applicant', 'email' => 'jane@example.com', 'cover_letter' => 'I clean well.', 'cv_path' => 'cv.pdf', 'cv_name' => 'cv.pdf']);
        $application->setRelation('jobPost', new JobPost(['title' => 'Cleaning Operative']));
        $html = view('mail.layout', (new JobApplicationReceived($application))->content()->with)->render();

        $this->assertStringContainsString('Jane Applicant applied for Cleaning Operative', $html);
        $this->assertStringContainsString('I clean well.', $html);
        $this->assertStringContainsString('Their CV is attached', $html);
    }

    public function test_only_a_real_date_is_put_into_words(): void
    {
        $this->assertSame('Friday 1 January 2027', MailText::value('2027-01-01'));
        $this->assertSame('2026-02-31', MailText::value('2026-02-31'));
        $this->assertSame('20:00', MailText::value('20:00'));
        $this->assertNull(MailText::phoneLink('ask'));
    }
}
