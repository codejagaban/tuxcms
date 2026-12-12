<?php

namespace Tests\Feature;

use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\User;
use App\Models\WaitlistSignup;
use Illuminate\Support\Facades\View;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * The sidebar's counts, and which enquiries and applications each person
 * has not read yet.
 */
class InboxCountsTest extends TestCase
{
    private function enquiry(array $fields = []): Enquiry
    {
        return Enquiry::create(array_merge(['type' => 'contact', 'name' => 'A', 'email' => 'a@example.com'], $fields));
    }

    private function application(): JobApplication
    {
        return JobApplication::forceCreate([
            'name' => 'B', 'email' => 'b@example.com', 'cover_letter' => 'Hello',
            'cv_path' => 'job-applications/b.pdf', 'cv_name' => 'b.pdf',
        ]);
    }

    public function test_counts_what_arrived_since_each_screen_was_opened(): void
    {
        $this->travelTo(now()->subDay());
        $user = $this->editor();
        $this->enquiry(['name' => 'Before they joined']);
        $this->travelBack();

        Sanctum::actingAs($user);
        $this->enquiry();
        $this->enquiry();
        $this->enquiry(['spam_reason' => 'link']);
        $this->application();

        $this->getJson('/api/v1/inbox/counts')
            ->assertOk()
            ->assertExactJson(['data' => ['enquiries' => 2, 'applications' => 1]]);

        $this->postJson('/api/v1/inbox/enquiries/seen')->assertOk();
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 0)->assertJsonPath('data.applications', 1);

        $this->travel(1)->minutes();
        $this->enquiry();
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 1);

        // Each person keeps their own place.
        Sanctum::actingAs($other = $this->editor());
        $other->forceFill(['created_at' => now()->subDays(2)])->save();
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 4);
    }

    public function test_a_message_stays_unread_until_that_person_opens_it(): void
    {
        Sanctum::actingAs($user = $this->editor());
        $this->travel(1)->minutes();
        $first = $this->enquiry(['name' => 'First']);
        $second = $this->enquiry(['name' => 'Second']);
        $application = $this->application();

        $unread = fn () => collect($this->getJson('/api/v1/enquiries')->assertOk()->json('data'))->pluck('unread', 'name')->all();
        $this->assertEquals(['Second' => true, 'First' => true], $unread());

        $this->postJson("/api/v1/inbox/enquiries/{$first->id}/read")->assertOk();
        $this->assertEquals(['Second' => true, 'First' => false], $unread());
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 1);
        // Opening it again changes nothing.
        $this->postJson("/api/v1/inbox/enquiries/{$first->id}/read")->assertOk();

        $this->deleteJson("/api/v1/inbox/enquiries/{$first->id}/read")->assertOk();
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 2);

        $this->postJson("/api/v1/inbox/applications/{$application->id}/read")->assertOk();
        $this->assertFalse($this->getJson('/api/v1/job-applications')->json('data.0.unread'));
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.applications', 0);

        // Marking all read reads everything so far.
        $this->postJson('/api/v1/inbox/enquiries/seen')->assertOk();
        $this->assertEquals(['Second' => false, 'First' => false], $unread());

        // Someone else has still read none of them.
        Sanctum::actingAs($this->editor());
        $this->travelTo($second->created_at->copy()->subMinute());
        $other = $this->editor();
        $this->travelBack();
        Sanctum::actingAs($other);
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.enquiries', 2);
        $this->postJson('/api/v1/inbox/waitlist/1/read')->assertNotFound();
    }

    public function test_the_waitlist_counts_only_on_a_site_that_keeps_one(): void
    {
        Sanctum::actingAs($this->editor());
        $this->getJson('/api/v1/inbox/counts')->assertJsonMissingPath('data.waitlist');

        View::addLocation(base_path('tests/Fixtures/views'));
        config(['site.theme' => 'waitlisttest']);
        $this->travel(1)->seconds();
        WaitlistSignup::create(['email' => 'c@example.com']);
        WaitlistSignup::create(['email' => 'd@example.com', 'spam_reason' => 'fast']);

        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.waitlist', 1);
        $this->postJson('/api/v1/inbox/waitlist/seen')->assertOk();
        $this->getJson('/api/v1/inbox/counts')->assertJsonPath('data.waitlist', 0);
    }

    public function test_only_people_who_read_the_inbox_get_counts(): void
    {
        Sanctum::actingAs(User::factory()->role('author')->create());
        $this->getJson('/api/v1/inbox/counts')->assertForbidden();
        $this->postJson('/api/v1/inbox/enquiries/seen')->assertForbidden();

        Sanctum::actingAs($this->editor());
        $this->postJson('/api/v1/inbox/pages/seen')->assertNotFound();
    }
}
