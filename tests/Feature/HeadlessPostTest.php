<?php

namespace Tests\Feature;

use App\Models\Author;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A site built elsewhere reads the published blog without signing in. */
class HeadlessPostTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withApiKey();
    }

    private function published(string $slug, array $attributes = [], array $tags = []): Post
    {
        $post = Post::create(['title' => ucfirst($slug), 'slug' => $slug, 'status' => 'published', 'body' => '<p>Words</p>', 'published_at' => now()->subDay(), ...$attributes]);
        $post->syncTagsWithType($tags, Post::TAG_TYPE);

        return $post;
    }

    public function test_published_posts_are_listed_newest_first_without_their_bodies(): void
    {
        $ada = Author::create(['name' => 'Ada']);
        $this->published('older', ['published_at' => now()->subDays(3), 'author_id' => $ada->id], ['News']);
        $this->published('newer', ['published_at' => now()->subDay()]);
        $this->published('draft', ['status' => 'draft']);

        $response = $this->getJson('/api/v1/public/posts')->assertOk();

        $response->assertJsonPath('meta.total', 2)
            ->assertJsonPath('data.0.slug', 'newer')
            ->assertJsonPath('data.1.slug', 'older')
            ->assertJsonPath('data.1.author', ['id' => $ada->id, 'name' => 'Ada'])
            ->assertJsonPath('data.1.tags', [['name' => 'News', 'slug' => 'news']])
            ->assertJsonPath('data.1.path', '/blog/older/');
        $this->assertArrayNotHasKey('body', $response->json('data.0'));
        $this->assertArrayNotHasKey('status', $response->json('data.0'));
    }

    public function test_posts_can_be_narrowed_by_tag_author_and_words(): void
    {
        $ada = Author::create(['name' => 'Ada']);
        $this->published('one', ['author_id' => $ada->id], ['News']);
        $this->published('two', [], ['Guides']);
        $this->published('three', ['title' => 'Moving house']);

        $this->getJson('/api/v1/public/posts?tag=news')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'one');
        $this->getJson('/api/v1/public/posts?author='.$ada->id)->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'one');
        $this->getJson('/api/v1/public/posts?search=moving')->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.slug', 'three');
    }

    public function test_one_post_comes_with_its_body_and_a_draft_is_not_found(): void
    {
        $this->published('hello', ['meta_description' => 'Say hello']);
        $this->published('secret', ['status' => 'draft']);

        $this->getJson('/api/v1/public/posts/hello')->assertOk()
            ->assertJsonPath('data.body', '<p>Words</p>')
            ->assertJsonPath('data.seo', ['title' => 'Hello', 'description' => 'Say hello']);
        $this->getJson('/api/v1/public/posts/secret')->assertNotFound();
    }

    public function test_tags_and_authors_count_only_published_posts(): void
    {
        $ada = Author::create(['name' => 'Ada']);
        Author::create(['name' => 'Nobody']);
        $this->published('one', ['author_id' => $ada->id], ['News', 'Guides']);
        $this->published('two', ['author_id' => $ada->id], ['News']);
        $this->published('draft', ['status' => 'draft', 'author_id' => $ada->id], ['Hidden']);

        $this->getJson('/api/v1/public/post-tags')->assertOk()->assertExactJson(['data' => [
            ['name' => 'Guides', 'slug' => 'guides', 'posts_count' => 1],
            ['name' => 'News', 'slug' => 'news', 'posts_count' => 2],
        ]]);
        $this->getJson('/api/v1/public/post-authors')->assertOk()->assertExactJson(['data' => [
            ['id' => $ada->id, 'name' => 'Ada', 'posts_count' => 2],
        ]]);
    }
}
