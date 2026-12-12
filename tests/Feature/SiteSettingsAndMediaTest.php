<?php

namespace Tests\Feature;

use App\Models\MailSetting;
use App\Models\Media;
use App\Models\MediaLibrary;
use App\Models\Post;
use App\Models\Setting;
use App\Models\Site;
use App\Models\Tag;
use App\Models\User;
use App\Support\CurrentSite;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Settings, the mailbox, tags and uploads stay on their own site. */
class SiteSettingsAndMediaTest extends TestCase
{
    private Site $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->other = Site::create(['name' => 'Other']);
    }

    public function test_each_site_has_its_own_settings_under_the_same_keys(): void
    {
        Setting::set('site_name', 'Mine');
        $this->sites()->run($this->other, fn () => Setting::set('site_name', 'Theirs'));

        $this->assertSame('Mine', Setting::getString('site_name'));
        $this->assertSame('Theirs', $this->sites()->run($this->other, fn () => Setting::getString('site_name')));
        $this->assertSame(1, Setting::where('key', 'site_name')->count());
    }

    public function test_each_site_has_its_own_mailbox(): void
    {
        $this->sites()->run($this->other, fn () => MailSetting::create(['host' => 'smtp.example.com', 'port' => 465, 'security' => 'ssl', 'username' => 'them@example.com', 'password' => 'secret']));

        $this->assertNull(MailSetting::current());
        $this->assertSame('them@example.com', $this->sites()->run($this->other, fn () => MailSetting::current()?->username));
    }

    public function test_tags_with_the_same_name_are_separate_on_each_site(): void
    {
        $mine = Post::create(['title' => 'Mine', 'status' => 'draft']);
        $mine->syncTagsWithType(['Design'], Post::TAG_TYPE);
        $this->sites()->run($this->other, function (): void {
            Post::create(['title' => 'Theirs', 'status' => 'draft'])->syncTagsWithType(['Design', 'Theirs only'], Post::TAG_TYPE);
        });

        $this->assertSame(['Design'], Tag::getWithType(Post::TAG_TYPE)->pluck('name')->all());
        $this->assertSame(1, Tag::count());
        $this->assertSame(2, $this->sites()->run($this->other, fn () => Tag::count()));
    }

    public function test_uploads_are_only_found_on_their_own_site(): void
    {
        Storage::fake('public');
        $theirs = $this->sites()->run($this->other, fn () => $this->upload());

        $this->assertSame($this->other->id, $theirs->site_id);
        $this->assertNull(Media::find($theirs->id));

        Sanctum::actingAs(User::factory()->create()->assignRole('admin'));
        $this->getJson('/api/v1/media')->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/media/'.$theirs->id)->assertNotFound();
        $this->deleteJson('/api/v1/media/'.$theirs->id)->assertNotFound();

        $this->withApiKey();
        $this->getJson('/api/v1/public/media/'.$theirs->id)->assertNotFound();
    }

    public function test_a_self_hosted_install_keeps_uploads_where_they_were(): void
    {
        Storage::fake('public');
        $media = $this->upload();

        $this->assertSame("{$media->id}/room.jpg", $media->getPathRelativeToRoot());
    }

    public function test_in_the_cloud_each_sites_uploads_have_their_own_folder(): void
    {
        Storage::fake('public');
        config(['tuxcms.cloud' => true]);
        $this->sites()->set($this->other);

        $media = $this->upload();

        $this->assertSame("sites/{$this->other->id}/{$media->id}/room.jpg", $media->getPathRelativeToRoot());
        Storage::disk('public')->assertExists("sites/{$this->other->id}/{$media->id}/room.jpg");
    }

    public function test_an_upload_in_a_site_folder_is_found_by_its_address(): void
    {
        Storage::fake('public');
        $media = $this->upload();
        $this->withApiKey();

        $this->getJson('/api/v1/public/media?url='.urlencode("/storage/sites/1/{$media->id}/room.jpg"))->assertOk()
            ->assertJsonPath('data.id', $media->id);
    }

    private function upload(): Media
    {
        return MediaLibrary::singleton()->addMedia(UploadedFile::fake()->image('room.jpg', 600, 400))->toMediaCollection('library');
    }

    private function sites(): CurrentSite
    {
        return app(CurrentSite::class);
    }
}
