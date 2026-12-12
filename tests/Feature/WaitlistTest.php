<?php

namespace Tests\Feature;

use App\Models\Enquiry;
use App\Models\Site;
use App\Models\User;
use App\Models\WaitlistSignup;
use App\Support\InvalidThemeManifest;
use App\Support\SpamFilter;
use App\Support\ThemeManifest;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\View;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * The waitlist is its own kind of form: an email address on a list that can
 * be exported, apart from the inbox's enquiries.
 */
class WaitlistTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        View::addLocation(base_path('tests/Fixtures/views'));
        config(['site.theme' => 'waitlisttest']);
    }

    private function join(array $fields = [], array $headers = [])
    {
        return $this->postJson('/api/v1/waitlist', array_merge([
            'email' => 'ada@example.com',
            'form_token' => SpamFilter::issueToken(time() - 40),
        ], $fields), $headers);
    }

    public function test_an_email_alone_joins_the_list_and_nothing_is_emailed(): void
    {
        Mail::fake();

        $this->join(['email' => ' Ada@Example.com '], ['Referer' => 'http://localhost/beta?x=1'])
            ->assertCreated()->assertJsonPath('message', 'Thank you. You are on the list.');

        $signup = WaitlistSignup::sole();
        $this->assertSame('ada@example.com', $signup->email);
        $this->assertNull($signup->name);
        $this->assertSame('/beta', $signup->source);
        $this->assertNull($signup->spam_reason);
        $this->assertSame(0, Enquiry::count());
        Mail::assertNothingSent();
    }

    public function test_joining_twice_keeps_one_place_and_gives_the_same_answer(): void
    {
        $this->join(['name' => 'Ada'])->assertCreated();
        $this->join(['email' => 'ADA@example.com', 'name' => 'Someone else'])->assertCreated();

        $this->assertSame('Ada', WaitlistSignup::sole()->name);
    }

    public function test_it_needs_a_real_email_and_an_empty_honeypot(): void
    {
        $this->join(['email' => 'not an email'])->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->join(['website' => 'http://spam.example'])->assertUnprocessable();

        $this->assertSame(0, WaitlistSignup::count());
    }

    public function test_a_site_whose_theme_has_no_waitlist_takes_none(): void
    {
        config(['site.theme' => 'schematest']);

        $this->join()->assertNotFound();
        $this->assertSame(0, WaitlistSignup::count());
    }

    public function test_the_theme_flag_must_be_true_or_false(): void
    {
        $this->assertTrue(ThemeManifest::hasWaitlist('waitlisttest'));
        $this->assertFalse(ThemeManifest::hasWaitlist('schematest'));
        $this->assertFalse(ThemeManifest::hasWaitlist(null));

        $path = base_path('tests/Fixtures/views/site/themes/waitlisttest/theme.json');
        $was = file_get_contents($path);
        file_put_contents($path, '{"sections": {}, "waitlist": "yes please"}');

        try {
            $this->expectException(InvalidThemeManifest::class);
            ThemeManifest::hasWaitlist('waitlisttest');
        } finally {
            file_put_contents($path, $was);
        }
    }

    public function test_one_sent_without_opening_the_page_is_held_off_the_list(): void
    {
        $this->join(['form_token' => null])->assertCreated();

        $this->assertNotNull(WaitlistSignup::sole()->spam_reason);

        // The same person, now through the form: on the list.
        $this->join()->assertCreated();
        $this->assertNull(WaitlistSignup::sole()->spam_reason);
    }

    public function test_a_plain_form_goes_back_to_its_page(): void
    {
        $this->post('/api/v1/waitlist', ['email' => 'ada@example.com', 'redirect' => '/?sent=1#joined'])
            ->assertRedirect('/?sent=1#joined');
        $this->assertSame(1, WaitlistSignup::count());

        $this->post('/api/v1/waitlist', ['email' => 'nope'], ['Referer' => 'http://localhost/beta'])
            ->assertRedirect('/beta?sent=0');
    }

    public function test_the_list_is_for_those_who_read_the_inbox(): void
    {
        WaitlistSignup::create(['email' => 'ada@example.com']);
        WaitlistSignup::create(['email' => 'bot@example.com', 'spam_reason' => 'Sent without opening the form page']);

        $this->getJson('/api/v1/waitlist')->assertUnauthorized();
        $this->get('/api/v1/waitlist/export')->assertUnauthorized();

        Sanctum::actingAs(User::factory()->role('author')->create());
        $this->getJson('/api/v1/waitlist')->assertForbidden();
        $this->get('/api/v1/waitlist/export')->assertForbidden();

        Sanctum::actingAs(User::factory()->role('editor')->create());
        $this->getJson('/api/v1/waitlist')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.email', 'ada@example.com')
            ->assertJsonPath('meta.joined', 1)
            ->assertJsonPath('meta.held', 1);
        $this->getJson('/api/v1/waitlist?held=1')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.email', 'bot@example.com');
    }

    public function test_the_list_can_be_searched(): void
    {
        WaitlistSignup::create(['email' => 'ada@example.com', 'name' => 'Ada']);
        WaitlistSignup::create(['email' => 'grace@example.org']);
        Sanctum::actingAs($this->editor());

        $this->getJson('/api/v1/waitlist?q=grace')->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.email', 'grace@example.org')
            ->assertJsonPath('meta.joined', 2);
        // A % is looked for as typed, not as "anything".
        $this->getJson('/api/v1/waitlist?q=%25')->assertJsonCount(0, 'data');
    }

    public function test_the_export_is_a_csv_of_everyone_on_the_list_oldest_first(): void
    {
        $this->travelTo('2026-12-01 09:00:00');
        WaitlistSignup::create(['email' => 'ada@example.com', 'name' => 'Ada, Countess', 'source' => '/']);
        $this->travelTo('2026-12-02 10:30:00');
        WaitlistSignup::create(['email' => 'grace@example.org', 'name' => '=HYPERLINK("http://x")']);
        WaitlistSignup::create(['email' => 'bot@example.com', 'spam_reason' => 'Held']);
        Sanctum::actingAs($this->editor());

        $response = $this->get('/api/v1/waitlist/export')->assertOk()
            ->assertHeader('Content-Type', 'text/csv; charset=UTF-8')
            ->assertDownload('waitlist-2026-12-02.csv');

        $this->assertSame(
            "\xEF\xBB\xBFEmail,Name,Joined,Page\n"
            ."ada@example.com,\"Ada, Countess\",\"2026-12-01 09:00:00\",/\n"
            // Kept as text, so a spreadsheet does not run it.
            ."grace@example.org,\"'=HYPERLINK(\"\"http://x\"\")\",\"2026-12-02 10:30:00\",\n",
            $response->streamedContent()
        );
    }

    public function test_a_held_address_can_be_put_on_the_list_or_removed(): void
    {
        $held = WaitlistSignup::create(['email' => 'real@example.com', 'spam_reason' => 'Sent without opening the form page']);
        $junk = WaitlistSignup::create(['email' => 'junk@example.com', 'spam_reason' => 'Sent without opening the form page']);
        $kept = WaitlistSignup::create(['email' => 'ada@example.com']);
        Sanctum::actingAs($this->editor());

        $this->postJson("/api/v1/waitlist/{$held->id}/release")->assertOk();
        $this->postJson("/api/v1/waitlist/{$held->id}/release")->assertStatus(422);
        $this->assertNull($held->fresh()->spam_reason);

        $this->deleteJson('/api/v1/waitlist/held')->assertOk()->assertJsonPath('deleted', 1);
        $this->assertNull($junk->fresh());

        $this->postJson('/api/v1/waitlist/delete', ['ids' => [$held->id]])->assertOk()->assertJsonPath('deleted', 1);
        $this->deleteJson("/api/v1/waitlist/{$kept->id}")->assertOk();
        $this->assertSame(0, WaitlistSignup::count());
    }

    public function test_held_addresses_are_cleared_after_thirty_days(): void
    {
        $old = WaitlistSignup::create(['email' => 'old@example.com', 'spam_reason' => 'Held']);
        $old->forceFill(['created_at' => now()->subDays(31)])->save();
        WaitlistSignup::create(['email' => 'new@example.com', 'spam_reason' => 'Held']);
        $joined = WaitlistSignup::create(['email' => 'ada@example.com']);
        $joined->forceFill(['created_at' => now()->subDays(90)])->save();

        Artisan::call('spam:prune');

        $this->assertSame(['ada@example.com', 'new@example.com'], WaitlistSignup::orderBy('email')->pluck('email')->all());
    }

    public function test_the_dashboard_is_told_whether_the_site_keeps_a_waitlist(): void
    {
        Sanctum::actingAs($this->editor());
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.has_waitlist', true);

        // A theme without one, and nothing on the list.
        config(['site.theme' => 'schematest']);
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.has_waitlist', false);

        // A list from before is still shown.
        WaitlistSignup::create(['email' => 'ada@example.com']);
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.has_waitlist', true);
    }

    public function test_waitlist_enquiries_from_before_move_onto_the_list(): void
    {
        Schema::drop('waitlist_signups');
        $row = fn (array $with) => array_merge([
            'site_id' => Site::value('id'), 'type' => 'waitlist', 'name' => 'Waitlist', 'delivery_status' => 'sent', 'spam_reason' => null,
            'created_at' => '2026-12-05 08:00:00', 'updated_at' => '2026-12-05 08:00:00',
        ], $with);
        Enquiry::insert([
            $row(['email' => 'Ada@example.com']),
            $row(['email' => 'ada@example.com', 'created_at' => '2026-12-05 09:00:00']),
            $row(['email' => 'bot@example.com', 'delivery_status' => 'spam', 'spam_reason' => 'Sent without opening the form page']),
            // Held first, then sent properly: a real person.
            $row(['email' => 'twice@example.com', 'delivery_status' => 'spam', 'spam_reason' => 'Too fast']),
            $row(['email' => 'twice@example.com', 'created_at' => '2026-12-05 10:00:00']),
            $row(['type' => 'contact', 'name' => 'Pat', 'email' => 'pat@example.com']),
        ]);

        (require database_path('migrations/2026_12_06_000001_create_waitlist_signups_table.php'))->up();

        $this->assertSame(['pat@example.com'], Enquiry::pluck('email')->all());
        // The list is as that migration made it, before signups belonged to
        // a site, so it is read directly.
        $this->assertSame(
            ['ada@example.com' => null, 'bot@example.com' => 'Sent without opening the form page', 'twice@example.com' => null],
            DB::table('waitlist_signups')->orderBy('email')->pluck('spam_reason', 'email')->all()
        );
        $ada = DB::table('waitlist_signups')->where('email', 'ada@example.com')->first();
        $this->assertNull($ada->name);
        $this->assertSame('2026-12-05 08:00:00', (string) $ada->created_at);
    }
}
