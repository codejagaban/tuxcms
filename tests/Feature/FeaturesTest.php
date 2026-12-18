<?php

namespace Tests\Feature;

use App\Models\JobPost;
use App\Models\Post;
use App\Models\Setting;
use App\Support\PublishState;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** The dashboard lists the blog and jobs only on a site that uses them. */
class FeaturesTest extends TestCase
{
    private function features(): array
    {
        return $this->getJson('/api/v1/auth/me')->assertOk()->json('data.features');
    }

    public function test_a_site_with_no_posts_or_vacancies_is_shown_neither(): void
    {
        Sanctum::actingAs($this->editor());

        $this->assertSame(['blog' => false, 'jobs' => false], $this->features());
    }

    public function test_a_site_that_holds_posts_or_vacancies_is_shown_them(): void
    {
        Sanctum::actingAs($this->editor());

        Post::create(['title' => 'One', 'slug' => 'one', 'status' => 'draft']);
        $this->assertSame(['blog' => true, 'jobs' => false], $this->features());

        JobPost::create(['title' => 'Carer', 'slug' => 'carer', 'summary' => 'Care work', 'status' => 'draft']);
        $this->assertSame(['blog' => true, 'jobs' => true], $this->features());
    }

    public function test_the_sites_own_choice_wins_either_way(): void
    {
        Sanctum::actingAs($this->editor());
        Post::create(['title' => 'One', 'slug' => 'one', 'status' => 'draft']);

        Setting::set('feature_blog', '0');
        Setting::set('feature_jobs', '1');

        $this->assertSame(['blog' => false, 'jobs' => true], $this->features());
    }

    public function test_switching_a_feature_leaves_nothing_to_publish(): void
    {
        Sanctum::actingAs($this->editor());
        PublishState::markPublished(now());
        $this->travel(1)->minutes();

        $this->putJson('/api/v1/settings', ['settings' => ['feature_blog' => '1', 'feature_jobs' => '0']])->assertOk();

        $this->assertFalse(PublishState::hasPendingChanges());
        $this->assertSame(['blog' => true, 'jobs' => false], $this->features());

        $this->putJson('/api/v1/settings', ['settings' => ['feature_blog' => '0', 'site_tagline' => 'New']])->assertOk();
        $this->assertTrue(PublishState::hasPendingChanges());
    }
}
