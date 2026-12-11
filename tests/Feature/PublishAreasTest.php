<?php

namespace Tests\Feature;

use App\Models\JobPost;
use App\Models\Post;
use App\Support\PublishState;
use Tests\TestCase;

/** Publish knows which areas of the site changed since the last one. */
class PublishAreasTest extends TestCase
{
    public function test_before_the_first_publish_everything_has_changed(): void
    {
        $this->assertSame(PublishState::AREAS, PublishState::changedAreas());
    }

    public function test_each_edit_marks_its_own_area(): void
    {
        PublishState::markPublished(now()->subMinute());
        $this->assertSame([], PublishState::changedAreas());

        Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'published', 'body' => '<p>Hi</p>', 'published_at' => now()]);
        $this->assertSame(['posts'], PublishState::changedAreas());

        JobPost::create([
            'title' => 'Carer', 'slug' => 'carer', 'location' => 'Leeds', 'summary' => 'Short.', 'description' => 'Long.',
            'responsibilities' => [], 'essential' => [], 'desirable' => [], 'benefits' => [],
            'application_email' => 'jobs@example.com', 'status' => 'published', 'published_at' => now(),
        ]);
        PublishState::markChanged();
        $this->assertSame(['posts', 'jobs', 'site'], PublishState::changedAreas());

        PublishState::markPublished(now()->addSecond());
        $this->assertSame([], PublishState::changedAreas());
    }
}
