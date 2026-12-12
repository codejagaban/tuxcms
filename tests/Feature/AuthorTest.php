<?php

namespace Tests\Feature;

use App\Models\Author;
use App\Models\Page;
use App\Models\Post;
use App\Models\Site;
use App\Models\User;
use App\Services\Site\SiteBuilder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** A post's author is a name chosen in the editor, kept in its own list. */
class AuthorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Sanctum::actingAs(User::factory()->create());
    }

    public function test_authors_are_listed_by_name_with_their_post_counts(): void
    {
        $ada = Author::create(['name' => 'Ada Writer']);
        Author::create(['name' => 'Ben Byline']);
        Post::create(['title' => 'One', 'slug' => 'one', 'status' => 'draft', 'author_id' => $ada->id]);

        $this->getJson('/api/v1/post-authors')->assertOk()->assertJsonPath('data', [
            ['id' => $ada->id, 'name' => 'Ada Writer', 'posts_count' => 1],
            ['id' => $ada->id + 1, 'name' => 'Ben Byline', 'posts_count' => 0],
        ]);
    }

    public function test_adding_a_name_already_on_the_list_gives_back_that_author(): void
    {
        $id = $this->postJson('/api/v1/post-authors', ['name' => '  Ada   Writer '])
            ->assertCreated()->assertJsonPath('data.name', 'Ada Writer')->json('data.id');

        $this->postJson('/api/v1/post-authors', ['name' => 'ada writer'])->assertOk()->assertJsonPath('data.id', $id);
        $this->assertSame(1, Author::count());

        $this->postJson('/api/v1/post-authors', ['name' => ''])->assertUnprocessable();
    }

    public function test_an_author_is_renamed_and_removed_and_their_posts_stay(): void
    {
        $ada = Author::create(['name' => 'Ada Writr']);
        Author::create(['name' => 'Ben Byline']);
        $post = Post::create(['title' => 'One', 'slug' => 'one', 'status' => 'draft', 'author_id' => $ada->id]);

        $this->putJson("/api/v1/post-authors/{$ada->id}", ['name' => 'Ben Byline'])
            ->assertUnprocessable()->assertJsonValidationErrors('name');
        $this->putJson("/api/v1/post-authors/{$ada->id}", ['name' => 'Ada Writer'])
            ->assertOk()->assertJsonPath('data.name', 'Ada Writer');

        $this->deleteJson("/api/v1/post-authors/{$ada->id}")->assertNoContent();
        $this->assertNull($post->fresh()->author_id);
    }

    public function test_the_post_page_shows_the_chosen_author(): void
    {
        $output = storage_path('framework/testing/authors-'.uniqid());
        config(['site.output_path' => $output]);
        Page::factory()->homepage()->create();
        Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'published', 'published_at' => now()->subDay(),
            'author_id' => Author::create(['name' => 'Ada Writer'])->id]);

        try {
            app(SiteBuilder::class)->build();
            $html = File::get($output.'/blog/hello/index.html');
            $this->assertStringContainsString('Ada Writer', $html);
            $this->assertStringContainsString('"author":{"@type":"Person","name":"Ada Writer"}', $html);
        } finally {
            File::deleteDirectory($output);
        }
    }

    public function test_existing_posts_keep_the_name_they_showed_before(): void
    {
        $migration = require database_path('migrations/2026_11_29_000002_create_authors_table.php');
        $migration->down();

        $ada = User::factory()->create(['name' => 'Ada Writer']);
        $site = Site::value('id');
        DB::table('posts')->insert([
            ['site_id' => $site, 'title' => 'One', 'slug' => 'one', 'status' => 'draft', 'author_id' => $ada->id, 'created_at' => now(), 'updated_at' => now()],
            ['site_id' => $site, 'title' => 'Two', 'slug' => 'two', 'status' => 'draft', 'author_id' => $ada->id, 'created_at' => now(), 'updated_at' => now()],
            ['site_id' => $site, 'title' => 'Three', 'slug' => 'three', 'status' => 'draft', 'author_id' => null, 'created_at' => now(), 'updated_at' => now()],
        ]);

        $migration->up();

        // The authors table is back to how that migration left it, before
        // authors belonged to a site, so it is read directly.
        $this->assertSame(['Ada Writer'], DB::table('authors')->pluck('name')->all());
        $this->assertSame(['Ada Writer', 'Ada Writer', null], DB::table('posts')->leftJoin('authors', 'authors.id', '=', 'posts.author_id')->orderBy('posts.id')->pluck('authors.name')->all());
        $this->assertSame([$ada->id, $ada->id, null], DB::table('posts')->orderBy('id')->pluck('created_by')->all());
    }
}
