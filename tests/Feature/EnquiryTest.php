<?php

namespace Tests\Feature;

use App\Mail\EnquiryReceived;
use App\Models\Enquiry;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EnquiryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        // Staff requests are Crystal's kind of enquiry, declared in its theme.json.
        config(['site.theme' => 'crystal']);
    }

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'type' => 'staff_request',
            'name' => 'Pat Manager',
            'organisation' => 'Oak Lodge Care Home',
            'email' => 'pat@example.com',
            'phone' => '01234 567890',
            'message' => 'Night cover needed this weekend.',
            'consent' => '1',
            'form_token' => \App\Support\SpamFilter::issueToken(time() - 40),
            'details' => ['roles' => ['Healthcare Assistant'], 'shifts' => ['Sat Night', 'Sun Night']],
        ], $overrides);
    }

    public function test_staff_request_is_stored_and_emailed(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload())->assertCreated();

        $enquiry = Enquiry::sole();
        $this->assertSame(['Sat Night', 'Sun Night'], $enquiry->details['shifts']);
        $this->assertSame('sent', $enquiry->delivery_status);
        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->hasTo('office@example.com'));
    }

    public function test_each_form_can_have_its_own_recipient(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        Setting::updateOrCreate(['key' => 'enquiry_email_contact'], ['value' => 'support@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload(['type' => 'contact']))->assertCreated();
        $this->postJson('/api/v1/enquiries', $this->payload())->assertCreated();

        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->enquiry->type === 'contact' && $mail->hasTo('support@example.com'));
        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->enquiry->type === 'staff_request' && $mail->hasTo('office@example.com'));
    }

    public function test_enquiry_is_kept_when_no_recipient_is_configured(): void
    {
        Mail::fake();
        Setting::where('key', 'contact_email')->orWhere('key', 'like', 'enquiry_email%')->delete();

        $this->postJson('/api/v1/enquiries', $this->payload())->assertCreated();

        $this->assertSame('failed', Enquiry::sole()->delivery_status);
        Mail::assertNothingSent();
    }

    public function test_enquiry_requires_consent_and_rejects_bots(): void
    {
        $this->postJson('/api/v1/enquiries', $this->payload(['consent' => null]))
            ->assertUnprocessable()->assertJsonValidationErrors('consent');

        $this->postJson('/api/v1/enquiries', $this->payload(['website' => 'http://spam.example']))
            ->assertUnprocessable()->assertJsonValidationErrors('website');

        $this->assertSame(0, Enquiry::count());
    }

    public function test_inbox_requires_authentication(): void
    {
        $this->getJson('/api/v1/enquiries')->assertUnauthorized();

        Enquiry::create(['type' => 'contact', 'name' => 'A', 'email' => 'a@example.com']);
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/enquiries')->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_a_sales_pitch_is_held_and_not_emailed(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload([
            'type' => 'contact',
            'message' => 'I was going through your website. We help businesses rank higher on Google.',
        ]))->assertCreated();

        $this->assertSame('spam', Enquiry::sole()->delivery_status);
        $this->assertStringContainsString('Sales pitch', Enquiry::sole()->spam_reason);
        Mail::assertNothingSent();
    }

    public function test_an_offer_to_sell_a_domain_name_is_held(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        // As it reached a live site, through the real form page.
        $this->postJson('/api/v1/enquiries', $this->payload([
            'type' => 'contact',
            'message' => 'Hi team, I own IVEConsulting.com — a short, brandable domain for consulting firms. It is available for purchase. '
                .'If you are interested in securing it for your brand, please let me know and I can share pricing and transfer details. Best regards, Mostafa',
        ]))->assertCreated();

        $this->assertSame('spam', Enquiry::sole()->delivery_status);
        $this->assertStringContainsString('Sales pitch', Enquiry::sole()->spam_reason);
        Mail::assertNothingSent();
    }

    /** As they reached a live site, through the real form page. */
    public static function coldOutreach(): array
    {
        return [
            'clients' => ["Hi, does Horeb have room for more clients this year? If so, I can explain how we'd bring them to you. Thanks, Michael"],
            'conversations' => ['Hi, is Horeb looking to take on more clients in the new year? If so, we can start the conversations with businesses that need what you do and send the interested ones your way. Thanks, James'],
            'named only' => ['Hi, a thought for Acme. If so, we can handle the follow-ups for Acme each week. Thanks, Sam'],
            'call tracking' => ["Hi, I can set up call tracking on Horeb's ads free for 30 days, so you can see which ads bring in phone calls and move budget away from the ones that don't. Can I send you the details? Thanks, Jack"],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('coldOutreach')]
    public function test_cold_sales_outreach_is_held_and_not_emailed(string $message): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'site_name'], ['value' => 'Acme Care', 'group' => 'general']);
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload(['type' => 'contact', 'message' => $message]))->assertCreated();

        $this->assertSame('spam', Enquiry::sole()->delivery_status);
        $this->assertStringContainsString('Cold sales outreach', Enquiry::sole()->spam_reason);
        Mail::assertNothingSent();
    }

    public static function genuineEnquiries(): array
    {
        return [
            ['I need help on innovation funder visa, I also have a registered care agency business but still dormant because we have not been able to get a client'],
            ['I would like to know the cost implications for this. Thank you.'],
            ['Hello, good evening. I came across your Instagram advertisement regarding the care business setup. Can I send you my documents for review?'],
            ['I run a cleaning business and want more leads and more phone calls. Can you help me with a business plan?'],
            ['Are you taking on new clients this year? I need to consult with Henry on the Innovator Founder visa.'],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('genuineEnquiries')]
    public function test_a_customer_asking_for_help_is_never_held_as_outreach(string $message): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload(['type' => 'contact', 'message' => $message]))->assertCreated();

        $this->assertSame('sent', Enquiry::sole()->delivery_status);
        Mail::assertSent(EnquiryReceived::class);
    }

    public function test_an_owner_asking_about_prices_is_not_spam(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload([
            'message' => 'I own a care home in Leeds and we are interested in night cover. Could you share your pricing? Our domain email is down, so call me.',
        ]))->assertCreated();

        $this->assertSame('sent', Enquiry::sole()->delivery_status);
        $this->assertNull(Enquiry::sole()->spam_reason);
    }

    public function test_an_unclear_message_is_emailed_and_flagged_for_a_check(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload([
            'message' => 'We offer WordPress support if that is ever useful to you.',
        ]))->assertCreated();

        $this->assertSame('sent', Enquiry::sole()->delivery_status);
        $this->assertStringContainsString('Possible sales pitch', Enquiry::sole()->spam_reason);
        Mail::assertSent(EnquiryReceived::class);
    }

    public function test_mentioning_a_website_or_app_alone_is_not_spam(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload([
            'message' => 'Do you have a mobile app for booking shifts? We are a care home in Ashford.',
        ]))->assertCreated();

        $this->assertSame('sent', Enquiry::sole()->delivery_status);
        $this->assertNull(Enquiry::sole()->spam_reason);
    }

    public function test_a_submission_sent_too_fast_is_held(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);

        $this->postJson('/api/v1/enquiries', $this->payload(['form_token' => \App\Support\SpamFilter::issueToken()]))->assertCreated();
        $this->postJson('/api/v1/enquiries', $this->payload(['form_token' => (time() - 40).'.'.str_repeat('a', 64)]))->assertCreated();

        $this->assertSame(2, Enquiry::where('delivery_status', 'spam')->count());
        Mail::assertNothingSent();
    }

    public function test_a_repeated_or_foreign_script_message_is_held(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        $long = str_repeat('We need two healthcare assistants for nights next week. ', 3);

        $this->postJson('/api/v1/enquiries', $this->payload(['message' => $long]))->assertCreated();
        $this->postJson('/api/v1/enquiries', $this->payload(['message' => $long]))->assertCreated();
        $this->postJson('/api/v1/enquiries', $this->payload(['message' => 'Здравствуйте, предлагаем услуги продвижения сайтов']))->assertCreated();

        $this->assertSame(['sent', 'spam', 'spam'], Enquiry::orderBy('id')->pluck('delivery_status')->all());
    }

    public function test_the_site_can_fetch_a_form_token(): void
    {
        $token = $this->getJson('/api/v1/form-token')->assertOk()->json('token');

        $this->assertSame(0, \App\Support\SpamFilter::tokenAge($token));
    }

    public function test_a_held_enquiry_can_be_released_from_the_dashboard(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        $this->postJson('/api/v1/enquiries', $this->payload(['form_token' => null]))->assertCreated();
        $enquiry = Enquiry::sole();
        Mail::assertNothingSent();

        $this->postJson("/api/v1/enquiries/{$enquiry->id}/release")->assertUnauthorized();

        Sanctum::actingAs(User::factory()->create());
        $this->postJson("/api/v1/enquiries/{$enquiry->id}/release")->assertOk()->assertJsonPath('delivery_status', 'sent');

        $this->assertNull($enquiry->fresh()->spam_reason);
        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->hasTo('office@example.com'));

        // Only held enquiries can be released, so nothing is emailed twice.
        $this->postJson("/api/v1/enquiries/{$enquiry->id}/release")->assertStatus(422);
    }

    public function test_the_dashboard_can_list_only_held_enquiries_and_count_them(): void
    {
        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        $this->postJson('/api/v1/enquiries', $this->payload())->assertCreated();
        $this->postJson('/api/v1/enquiries', $this->payload(['form_token' => null, 'name' => 'Bot']))->assertCreated();

        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/enquiries')->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('meta.held', 1);
        $this->getJson('/api/v1/enquiries?held=1')->assertOk()
            ->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.name', 'Bot');
    }

    public function test_spam_can_be_deleted_one_at_a_time_or_all_held_at_once(): void
    {
        $make = fn (string $name, string $status) => Enquiry::forceCreate([
            'type' => 'contact', 'name' => $name, 'email' => 'a@example.com', 'delivery_status' => $status,
        ]);
        $held = $make('Held one', 'spam');
        $make('Held two', 'spam');
        $slipped = $make('Slipped through', 'sent');
        $make('Genuine', 'sent');

        $this->deleteJson("/api/v1/enquiries/{$held->id}")->assertUnauthorized();

        // Someone who cannot read the inbox cannot clear it either.
        Sanctum::actingAs(User::factory()->role('author')->create());
        $this->deleteJson("/api/v1/enquiries/{$held->id}")->assertForbidden();
        $this->deleteJson('/api/v1/enquiries/held')->assertForbidden();

        Sanctum::actingAs(User::factory()->role('editor')->create());

        // Spam the filter missed can go too.
        $this->deleteJson("/api/v1/enquiries/{$slipped->id}")->assertOk();
        $this->deleteJson("/api/v1/enquiries/{$held->id}")->assertOk();
        $this->deleteJson('/api/v1/enquiries/held')->assertOk()
            ->assertJsonPath('deleted', 1)->assertJsonPath('message', 'Deleted 1 held enquiry.');

        $this->assertSame(['Genuine'], Enquiry::pluck('name')->all());
    }

    public function test_several_ticked_enquiries_can_be_deleted_together(): void
    {
        $make = fn (string $name) => Enquiry::forceCreate(['type' => 'contact', 'name' => $name, 'email' => 'a@example.com', 'delivery_status' => 'sent']);
        $one = $make('One');
        $two = $make('Two');
        $make('Kept');

        $this->postJson('/api/v1/enquiries/delete', ['ids' => [$one->id]])->assertUnauthorized();

        Sanctum::actingAs(User::factory()->role('author')->create());
        $this->postJson('/api/v1/enquiries/delete', ['ids' => [$one->id]])->assertForbidden();

        Sanctum::actingAs(User::factory()->role('editor')->create());
        $this->postJson('/api/v1/enquiries/delete', ['ids' => []])->assertUnprocessable();
        $this->postJson('/api/v1/enquiries/delete', ['ids' => ['1; drop table enquiries']])->assertUnprocessable();
        $this->postJson('/api/v1/enquiries/delete', ['ids' => range(1, 101)])->assertUnprocessable();

        $this->postJson('/api/v1/enquiries/delete', ['ids' => [$one->id, $two->id, 9999]])->assertOk()
            ->assertJsonPath('deleted', 2)->assertJsonPath('message', 'Deleted 2 enquiries.');

        $this->assertSame(['Kept'], Enquiry::pluck('name')->all());
    }

    public function test_old_held_spam_is_deleted_and_everything_else_is_kept(): void
    {
        $make = fn (string $name, string $status, int $daysOld) => Enquiry::forceCreate([
            'type' => 'contact', 'name' => $name, 'email' => 'a@example.com',
            'delivery_status' => $status, 'created_at' => now()->subDays($daysOld),
        ]);
        $make('Old spam', 'spam', 31);
        $make('Recent spam', 'spam', 5);
        $make('Old genuine', 'sent', 400);

        $this->artisan('spam:prune')->assertSuccessful();

        $this->assertSame(['Recent spam', 'Old genuine'], Enquiry::orderBy('id')->pluck('name')->all());
    }

    public function test_a_form_can_send_any_fields_and_they_are_kept_as_details(): void
    {
        Mail::fake();

        $this->postJson('/api/v1/enquiries', [
            'name' => 'Sam', 'email' => 'sam@example.com', 'consent' => '1',
            'form_token' => \App\Support\SpamFilter::issueToken(time() - 40),
            'message' => 'Do you cover Leeds?',
            'Service' => 'Night cover',
            'how-did-you-hear' => 'A friend',
        ])->assertCreated();

        $enquiry = Enquiry::sole();
        $this->assertSame('contact', $enquiry->type);
        $this->assertSame(['service' => 'Night cover', 'how_did_you_hear' => 'A friend'], $enquiry->details);
    }

    public function test_common_names_for_the_inbox_fields_land_in_their_columns(): void
    {
        Mail::fake();

        $this->postJson('/api/v1/enquiries', [
            'Name' => 'Sam Lee', 'Email Address' => 'sam@example.com', 'Phone Number' => '07700 900000',
            'Company' => 'Lee & Co', 'Message' => 'Hello there', 'consent' => '1',
        ])->assertCreated();

        $enquiry = Enquiry::sole();
        $this->assertSame(['Sam Lee', 'sam@example.com', '07700 900000', 'Lee & Co', 'Hello there'],
            [$enquiry->name, $enquiry->email, $enquiry->phone, $enquiry->organisation, $enquiry->message]);
        $this->assertSame([], $enquiry->details);
    }

    public function test_a_form_written_for_web3forms_leaves_its_own_fields_out(): void
    {
        Mail::fake();

        $this->postJson('/api/v1/enquiries', [
            'name' => 'Sam', 'email' => 'sam@example.com', 'consent' => '1',
            'access_key' => 'abc', 'subject' => 'New enquiry', 'from_name' => 'Site', 'botcheck' => '',
        ])->assertCreated();

        $this->assertSame([], Enquiry::sole()->details);
    }

    public function test_a_plain_form_post_goes_back_to_its_page_marked_sent(): void
    {
        Mail::fake();

        $this->post('/api/v1/enquiries', $this->payload(), ['Referer' => 'http://localhost/contact/?ref=ad#form'])
            ->assertStatus(303)
            ->assertRedirect('/contact/?sent=1&ref=ad#form');

        $this->assertSame(1, Enquiry::count());
    }

    public function test_a_plain_form_post_can_go_to_a_thank_you_page_on_this_site_only(): void
    {
        Mail::fake();

        $this->post('/api/v1/enquiries', $this->payload(['redirect' => '/thank-you/']))
            ->assertRedirect('/thank-you/');

        foreach (['https://evil.example/', '//evil.example/', '/\evil.example/'] as $away) {
            $this->post('/api/v1/enquiries', $this->payload(['redirect' => $away]), ['Referer' => 'https://evil.example/page'])
                ->assertRedirect('/?sent=1');
        }
    }

    public function test_a_plain_form_post_with_something_missing_goes_back_marked_not_sent(): void
    {
        $this->post('/api/v1/enquiries', $this->payload(['email' => '']), ['Referer' => 'http://localhost/contact/'])
            ->assertRedirect('/contact/?sent=0');

        $this->assertSame(0, Enquiry::count());
    }

    public function test_the_email_comes_from_website_at_the_sites_own_domain(): void
    {
        config(['site.url' => 'https://www.crystalservicesltd.co.uk', 'tuxcms.mail_from' => null]);
        $this->assertSame('website@crystalservicesltd.co.uk', \App\Support\Site::mailFrom()->address);

        Mail::fake();
        Setting::updateOrCreate(['key' => 'contact_email'], ['value' => 'office@example.com', 'group' => 'contact']);
        $this->postJson('/api/v1/enquiries', $this->payload())->assertCreated();
        // The sender's name is the visitor's, so the inbox shows who wrote.
        $name = \App\Support\Site::name();
        Mail::assertSent(EnquiryReceived::class, fn ($mail) => $mail->hasFrom('website@crystalservicesltd.co.uk', "Pat Manager via {$name}")
            && $mail->hasReplyTo('pat@example.com'));
        // A name cannot carry its own headers or address.
        $this->assertSame("Eve Bcc: x@evil.test via {$name}", \App\Support\Site::mailFrom("Eve\r\nBcc: <x@evil.test>")->name);

        // A server that names its own sender keeps it.
        config(['tuxcms.mail_from' => 'notices@agency.test']);
        $this->assertSame('notices@agency.test', \App\Support\Site::mailFrom()->address);

        // No real domain yet: the mailer's own address.
        config(['site.url' => 'http://127.0.0.1:8090', 'tuxcms.mail_from' => null, 'mail.from.address' => 'fallback@example.com']);
        $this->assertSame('fallback@example.com', \App\Support\Site::mailFrom()->address);
    }
}
