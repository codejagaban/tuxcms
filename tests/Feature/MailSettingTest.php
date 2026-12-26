<?php

namespace Tests\Feature;

use App\Mail\EnquiryReceived;
use App\Mail\MailboxTest;
use App\Models\MailSetting;
use App\Models\Setting;
use App\Models\Site as SiteModel;
use App\Models\User;
use App\Support\CurrentSite;
use App\Support\OutgoingMail;
use App\Support\Site;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Mail\Transport\ArrayTransport;
use Laravel\Sanctum\Sanctum;
use Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport;
use Tests\TestCase;

class MailSettingTest extends TestCase
{
    private function mailbox(array $overrides = []): array
    {
        return array_merge([
            'host' => 'smtp.gmail.com',
            'port' => 587,
            'security' => 'starttls',
            'username' => 'info@example.co.uk',
            'password' => 'abcd efgh ijkl mnop',
            'from_address' => '',
        ], $overrides);
    }

    public function test_only_people_who_manage_settings_can_see_or_change_it(): void
    {
        $this->getJson('/api/v1/mail-settings')->assertUnauthorized();

        Sanctum::actingAs(User::factory()->role('editor')->create());
        $this->getJson('/api/v1/mail-settings')->assertForbidden();
        $this->putJson('/api/v1/mail-settings', $this->mailbox())->assertForbidden();
        $this->postJson('/api/v1/mail-settings/test')->assertForbidden();

        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->getJson('/api/v1/mail-settings')->assertOk()->assertJsonPath('data.mailbox', null);
    }

    public function test_the_password_is_kept_encrypted_and_never_sent_back(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $response = $this->putJson('/api/v1/mail-settings', $this->mailbox())->assertOk()
            ->assertJsonPath('data.mailbox.username', 'info@example.co.uk')
            ->assertJsonPath('data.mailbox.has_password', true);
        $this->assertStringNotContainsString('abcd', $response->getContent());
        $this->assertStringNotContainsString('abcdefgh', $this->getJson('/api/v1/mail-settings')->getContent());

        // Stored encrypted, with an app password's spaces taken out.
        $this->assertStringNotContainsString('abcdefgh', DB::table('mail_settings')->value('password'));
        $this->assertSame('abcdefghijklmnop', MailSetting::current()->password);

        // Nor does it leak through the ordinary settings, which every signed-in person reads.
        $this->assertStringNotContainsString('abcdefgh', $this->getJson('/api/v1/settings')->getContent());
    }

    public function test_saving_again_without_a_password_keeps_the_saved_one(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->putJson('/api/v1/mail-settings', $this->mailbox())->assertOk();

        $this->putJson('/api/v1/mail-settings', $this->mailbox(['password' => '', 'from_address' => 'website@example.co.uk']))->assertOk();

        $this->assertSame('abcdefghijklmnop', MailSetting::current()->password);
        $this->assertSame('website@example.co.uk', MailSetting::current()->from_address);
        $this->assertSame(1, MailSetting::count());
    }

    public function test_a_first_save_needs_a_password_and_sensible_values(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->putJson('/api/v1/mail-settings', $this->mailbox(['password' => '']))->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['security' => 'none']))->assertUnprocessable()->assertJsonValidationErrors('security');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['host' => 'smtp.gmail.com; rm -rf /']))->assertUnprocessable()->assertJsonValidationErrors('host');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['port' => 70000]))->assertUnprocessable()->assertJsonValidationErrors('port');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['from_address' => 'not an email']))->assertUnprocessable()->assertJsonValidationErrors('from_address');
    }

    public function test_form_emails_go_out_through_the_saved_mailbox_as_that_mailbox(): void
    {
        MailSetting::create($this->mailbox(['password' => 'secret-app-password', 'security' => 'ssl', 'port' => 465]));
        app()->forgetInstance('mail.manager');
        app('mail.manager');

        $this->assertSame(OutgoingMail::MAILER, config('mail.default'));
        $this->assertSame('smtps', config('mail.mailers.site.scheme'));
        $this->assertSame('smtp.gmail.com', config('mail.mailers.site.host'));
        $this->assertSame('secret-app-password', config('mail.mailers.site.password'));
        // Mail services only send as the mailbox that logs in.
        $this->assertSame('info@example.co.uk', Site::mailFrom('Jane')->address);
        $this->assertSame('Jane via '.Site::name(), Site::mailFrom('Jane')->name);
        $this->assertTrue(OutgoingMail::sends());
    }

    public function test_without_a_mailbox_the_site_keeps_its_own_mail_setup(): void
    {
        config(['mail.default' => 'log']);
        app()->forgetInstance('mail.manager');
        app('mail.manager');

        $this->assertSame('log', config('mail.default'));
        $this->assertFalse(OutgoingMail::sends());
    }

    public function test_the_test_button_emails_the_person_signed_in(): void
    {
        Mail::fake();
        Sanctum::actingAs(User::factory()->role('admin')->create(['email' => 'owner@example.com']));
        $this->putJson('/api/v1/mail-settings', $this->mailbox())->assertOk();

        $this->postJson('/api/v1/mail-settings/test')->assertOk()->assertJsonPath('message', 'Test email sent to owner@example.com.');

        Mail::assertSent(MailboxTest::class, fn ($mail) => $mail->hasTo('owner@example.com'));
    }

    public function test_the_test_button_says_plainly_when_nothing_can_send(): void
    {
        config(['mail.default' => 'log']);
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->postJson('/api/v1/mail-settings/test')->assertUnprocessable()
            ->assertJsonPath('message', 'This site is not set up to send email yet. Save a mailbox first.');
    }

    public function test_the_test_button_explains_a_mail_server_it_cannot_reach(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        // Nothing listens on port 1, so the connection is refused at once.
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['host' => '127.0.0.1', 'port' => 1]))->assertOk();

        $this->postJson('/api/v1/mail-settings/test')->assertUnprocessable()
            ->assertJsonPath('message', 'Could not reach the mail server. Check its name, port and security.');
    }

    public function test_removing_the_mailbox_stops_using_it(): void
    {
        Sanctum::actingAs(User::factory()->role('admin')->create());
        $this->putJson('/api/v1/mail-settings', $this->mailbox())->assertOk();

        $this->deleteJson('/api/v1/mail-settings')->assertOk()->assertJsonPath('data.mailbox', null);

        $this->assertSame(0, MailSetting::count());
    }

    public function test_an_enquiry_is_still_emailed_with_a_mailbox_saved(): void
    {
        // Saved before the request's mailer starts, as it is on a live site.
        MailSetting::create($this->mailbox());
        app()->forgetInstance('mail.manager');
        Mail::fake();
        config(['site.theme' => 'crystal']);
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', [
            'type' => 'contact', 'name' => 'Pat', 'email' => 'pat@example.com', 'consent' => '1',
            'message' => 'Night cover needed this weekend.',
            'form_token' => \App\Support\SpamFilter::issueToken(time() - 40),
        ])->assertCreated();

        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->hasTo('office@example.com') && $mail->hasFrom('info@example.co.uk'));
    }

    public function test_in_the_cloud_a_sites_own_emails_go_through_its_own_mailbox(): void
    {
        config(['tuxcms.cloud' => true, 'mail.default' => 'array', 'tuxcms.mail_from' => 'hello@tuxcms.example']);
        $sites = app(CurrentSite::class);
        $first = SiteModel::first();
        $other = SiteModel::create(['name' => 'Other']);
        $sites->run($first, fn () => MailSetting::create($this->mailbox(['password' => 'secret-app-password', 'security' => 'ssl', 'port' => 465])));

        $sites->run($first, function () use ($first) {
            $transport = OutgoingMail::mailer()->getSymfonyTransport();
            $this->assertInstanceOf(EsmtpTransport::class, $transport);
            $this->assertSame('smtp.gmail.com', $transport->getStream()->getHost());
            $this->assertSame('info@example.co.uk', $transport->getUsername());
            $this->assertSame('secret-app-password', config('mail.mailers.site-'.$first->id.'.password'));
            $this->assertSame('info@example.co.uk', Site::mailFrom('Jane')->address);
        });

        // Sign-up and invitation emails, and every other site, stay on TuxCMS's mailer.
        $this->assertSame('array', config('mail.default'));
        $sites->run($other, function () {
            $this->assertInstanceOf(ArrayTransport::class, OutgoingMail::mailer()->getSymfonyTransport());
            $this->assertSame('hello@tuxcms.example', Site::mailFrom('Jane')->address);
        });
    }

    public function test_in_the_cloud_a_mailbox_is_only_a_public_mail_server_on_a_mail_port(): void
    {
        config(['tuxcms.cloud' => true]);
        app(CurrentSite::class)->set(SiteModel::first());
        Sanctum::actingAs(User::factory()->role('admin')->create());

        $this->getJson('/api/v1/mail-settings')->assertOk()->assertJsonPath('data.mailbox', null);
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['host' => 'localhost']))->assertStatus(422)->assertJsonValidationErrors('host');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['host' => '10.0.0.5']))->assertStatus(422)->assertJsonValidationErrors('host');
        $this->putJson('/api/v1/mail-settings', $this->mailbox(['port' => 3306]))->assertStatus(422)->assertJsonValidationErrors('port');
        $this->assertSame(0, MailSetting::count());
    }
}
