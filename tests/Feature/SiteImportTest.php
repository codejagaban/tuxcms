<?php

namespace Tests\Feature;

use App\Models\Author;
use App\Models\MediaLibrary;
use App\Models\Page;
use App\Models\PageSection;
use App\Models\Post;
use App\Models\Seo;
use App\Models\Setting;
use App\Models\Site;
use App\Support\CurrentSite;
use App\Support\SiteImport;
use App\Support\SiteSchema;
use App\Support\Sites;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Tests\TestCase;

class SiteImportTest extends TestCase
{
    private Site $first;

    private Site $other;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        $this->first = Site::query()->orderBy('id')->firstOrFail();
        $this->other = Site::create(['name' => 'Other']);
    }

    public function test_a_sites_export_fills_an_empty_site_with_everything_pointing_at_the_new_rows(): void
    {
        $export = $this->exportOfASite();

        $counts = SiteImport::run($this->other, $export, Storage::disk('public')->path(''));

        $this->assertSame(2, $counts['pages']);
        $this->assertSame(1, $counts['posts']);
        $this->assertSame(1, $counts['media']);

        app(CurrentSite::class)->run($this->other, function (): void {
            $child = Page::where('slug', 'editing')->firstOrFail();
            $this->assertSame('features', $child->parent->slug);
            $this->assertSame($this->other->id, $child->parent->site_id);
            $this->assertSame('Edit in place', Seo::where('seoable_id', $child->id)->value('meta_title'));

            $post = Post::where('slug', 'hello')->firstOrFail();
            $this->assertSame('Ada', Author::findOrFail($post->author_id)->name);
            $this->assertSame(['Design'], $post->tagsWithType(Post::TAG_TYPE)->pluck('name')->all());

            $this->assertSame('Imported', Setting::get('site_tagline'));
            $this->assertSame(1, DB::table('settings')->where('site_id', $this->other->id)->where('key', 'site_tagline')->count());
        });
    }

    public function test_uploads_are_added_again_and_the_content_follows_them(): void
    {
        $export = $this->exportOfASite();
        $before = $export['uploads'][0]['url'];

        SiteImport::run($this->other, $export, Storage::disk('public')->path(''));

        app(CurrentSite::class)->run($this->other, function () use ($before): void {
            $media = MediaLibrary::singleton()->getFirstMedia('library');
            $address = parse_url($media->getUrl(), PHP_URL_PATH);

            $this->assertNotSame(parse_url($before, PHP_URL_PATH), $address);
            $this->assertSame('A room', $media->getCustomProperty('alt_text'));
            Storage::disk('public')->assertExists($media->getPathRelativeToRoot());

            $section = PageSection::where('type', 'text')->firstOrFail();
            $this->assertSame($address, $section->data['image']);
            $this->assertSame($address, Post::where('slug', 'hello')->value('cover_image'));
        });
    }

    public function test_the_sites_own_section_types_come_along(): void
    {
        SiteSchema::save($this->first, ['sections' => ['offers' => [
            'label' => 'Offers', 'fields' => ['data.note' => ['type' => 'text', 'label' => 'Note']], 'defaults' => [],
        ]]]);
        $export = $this->exportOfASite();

        SiteImport::run($this->other, $export);

        $this->assertSame('Offers', $this->other->fresh()->schema['sections']['offers']['label']);
        $this->assertSame(['offers'], array_keys(SiteSchema::for($this->other->fresh())['sections']));
    }

    public function test_a_site_that_already_has_content_is_left_alone(): void
    {
        $export = $this->exportOfASite();

        $this->expectException(RuntimeException::class);

        // The first site is the one the export came from: it is not empty.
        SiteImport::run($this->first, $export);
    }

    public function test_the_commands_write_a_file_and_read_it_back(): void
    {
        $this->exportOfASite();
        $file = tempnam(sys_get_temp_dir(), 'tux').'.json';

        $this->artisan('site:export', ['file' => $file, '--site' => $this->first->id])->assertSuccessful();
        $this->artisan('site:import', ['file' => $file, '--site' => $this->other->id, '--uploads' => Storage::disk('public')->path('')])->assertSuccessful();

        $this->assertSame(2, DB::table('pages')->where('site_id', $this->other->id)->count());
        @unlink($file);
    }

    /** A small site on the install's first site, and its export. */
    private function exportOfASite(): array
    {
        $media = MediaLibrary::singleton()->addMedia(UploadedFile::fake()->image('room.jpg', 600, 400))
            ->withCustomProperties(['alt_text' => 'A room'])->toMediaCollection('library');
        $address = parse_url($media->getUrl(), PHP_URL_PATH);

        $parent = Page::factory()->create(['title' => 'Features', 'slug' => 'features']);
        $child = Page::factory()->create(['title' => 'Editing', 'slug' => 'editing', 'parent_id' => $parent->id]);
        PageSection::create(['page_id' => $child->id, 'key' => 'intro', 'type' => 'text', 'title' => 'Intro', 'data' => ['image' => $address], 'order' => 1]);
        $child->seo()->create(['meta_title' => 'Edit in place']);

        $author = Author::create(['name' => 'Ada']);
        $post = Post::create(['title' => 'Hello', 'slug' => 'hello', 'status' => 'published', 'author_id' => $author->id, 'cover_image' => $address]);
        $post->syncTagsWithType(['Design'], Post::TAG_TYPE);

        Setting::set('site_tagline', 'Imported');
        // The new site has a tagline of its own already; the import replaces it.
        app(CurrentSite::class)->run($this->other, fn () => Setting::set('site_tagline', 'Before'));

        return json_decode(json_encode(Sites::export($this->first)), true);
    }
}
