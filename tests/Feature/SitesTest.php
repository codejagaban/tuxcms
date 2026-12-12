<?php

namespace Tests\Feature;

use App\Models\Author;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\JobPost;
use App\Models\Page;
use App\Models\PageSection;
use App\Models\Post;
use App\Models\Seo;
use App\Models\Site;
use App\Models\User;
use App\Models\WaitlistSignup;
use App\Support\CurrentSite;
use Illuminate\Database\Eloquent\Model;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

class SitesTest extends TestCase
{
    private Site $first;

    private Site $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->first = Site::query()->orderBy('id')->firstOrFail();
        $this->other = Site::create(['name' => 'Other']);
    }

    public function test_an_install_starts_with_one_site_that_content_joins_by_itself(): void
    {
        $this->assertSame(1, Site::where('id', '!=', $this->other->id)->count());

        $post = Post::create(['title' => 'Hello', 'status' => 'draft']);

        $this->assertSame($this->first->id, $post->site_id);
    }

    public function test_every_kind_of_content_stays_on_its_own_site(): void
    {
        $made = $this->sites()->run($this->other, fn () => $this->oneOfEach());

        foreach ($made as $model) {
            $this->assertSame($this->other->id, $model->site_id, $model::class.' was not given its site.');
            $this->assertNull($model::query()->find($model->getKey()), $model::class.' from another site was found.');
            $this->assertSame(0, $model::query()->count(), $model::class.' from another site was counted.');
        }

        $this->sites()->run($this->other, function () use ($made): void {
            foreach ($made as $model) {
                $this->assertNotNull($model::query()->find($model->getKey()), $model::class.' was not found on its own site.');
            }
        });
    }

    public function test_two_sites_can_use_the_same_addresses_and_author_names(): void
    {
        $mine = $this->oneOfEach();
        $theirs = $this->sites()->run($this->other, fn () => $this->oneOfEach());

        $this->assertSame($mine['page']->slug, $theirs['page']->slug);
        $this->assertSame($mine['post']->slug, $theirs['post']->slug);
        $this->assertSame($mine['job']->slug, $theirs['job']->slug);
        $this->assertSame($mine['author']->name, $theirs['author']->name);
        $this->assertSame('hello', $this->sites()->run(Site::create(['name' => 'Third']), fn () => Post::uniqueSlug('Hello')));
    }

    public function test_addresses_stay_unique_within_a_site(): void
    {
        Page::factory()->create(['title' => 'About', 'slug' => null]);
        $second = Page::factory()->create(['title' => 'About', 'slug' => null]);

        $this->assertSame('about-1', $second->slug);
    }

    public function test_the_dashboard_shows_only_the_sites_own_posts_and_tag_counts(): void
    {
        $theirs = $this->sites()->run($this->other, function () {
            $post = Post::create(['title' => 'Theirs', 'status' => 'draft']);
            $post->syncTagsWithType(['Design'], Post::TAG_TYPE);

            return $post;
        });

        Sanctum::actingAs(User::factory()->create());
        $mine = $this->postJson('/api/v1/posts', ['title' => 'Mine', 'body' => '<p>Body</p>', 'status' => 'draft', 'tags' => ['Design']])
            ->assertCreated()->json('data.id');

        $this->getJson('/api/v1/posts')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.id', $mine);
        $this->getJson('/api/v1/posts/'.$theirs->id)->assertNotFound();
        $this->getJson('/api/v1/post-tags')->assertJsonPath('data', [['name' => 'Design', 'slug' => 'design', 'posts_count' => 1]]);
    }

    public function test_the_same_post_address_can_be_saved_on_two_sites(): void
    {
        $this->sites()->run($this->other, fn () => Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'draft']));

        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/posts', ['title' => 'Hello', 'slug' => 'hello', 'body' => '<p>Body</p>', 'status' => 'draft'])
            ->assertCreated();
        $this->postJson('/api/v1/posts', ['title' => 'Hello again', 'slug' => 'hello', 'body' => '<p>Body</p>', 'status' => 'draft'])
            ->assertUnprocessable()->assertJsonValidationErrors('slug');
    }

    public function test_in_the_cloud_content_cannot_be_read_without_choosing_a_site(): void
    {
        config(['tuxcms.cloud' => true]);

        $this->expectException(RuntimeException::class);
        Post::query()->count();
    }

    public function test_in_the_cloud_a_chosen_site_is_used(): void
    {
        config(['tuxcms.cloud' => true]);
        $this->sites()->set($this->other);

        $post = Post::create(['title' => 'Hello', 'status' => 'draft']);

        $this->assertSame($this->other->id, $post->site_id);
        $this->assertSame(1, Post::query()->count());
    }

    /** @return array<string, Model> */
    private function oneOfEach(): array
    {
        $page = Page::factory()->create(['title' => 'About', 'slug' => 'about']);
        $post = Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'draft']);
        $job = JobPost::create(['title' => 'Manager', 'slug' => 'manager', 'location' => 'Leeds', 'job_type' => 'Full-time', 'summary' => 'Lead.', 'description' => 'Lead the team.', 'application_email' => 'jobs@example.com', 'status' => 'draft']);

        return [
            'page' => $page,
            'section' => PageSection::create(['page_id' => $page->id, 'key' => 'intro', 'type' => 'text', 'order' => 1]),
            'page_revision' => $page->revisions()->create(['content_hash' => 'a', 'snapshot' => []]),
            'seo' => Seo::create(['seoable_id' => $page->id, 'seoable_type' => $page->getMorphClass(), 'meta_title' => 'About']),
            'post' => $post,
            'post_revision' => $post->revisions()->create(['content_hash' => 'a', 'snapshot' => []]),
            'author' => Author::create(['name' => 'Ada Writer']),
            'job' => $job,
            'application' => JobApplication::create(['job_post_id' => $job->id, 'name' => 'Jane', 'email' => 'jane@example.com', 'cover_letter' => 'Hello.', 'cv_path' => 'job-applications/cv.pdf', 'cv_name' => 'cv.pdf']),
            'enquiry' => Enquiry::create(['type' => 'contact', 'name' => 'A', 'email' => 'a@example.com']),
            'signup' => WaitlistSignup::create(['email' => 'a@example.com']),
        ];
    }

    private function sites(): CurrentSite
    {
        return app(CurrentSite::class);
    }
}
