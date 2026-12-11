<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Tests\TestCase;

/** A site built elsewhere looks up an uploaded photo and its smaller copies. */
class HeadlessMediaTest extends TestCase
{
    use RefreshDatabase;

    private Media $media;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withApiKey();
        Storage::fake('public');
        Sanctum::actingAs(User::factory()->create()->assignRole('admin'));
        $id = $this->postJson('/api/v1/media', ['file' => UploadedFile::fake()->image('room.jpg', 1200, 800), 'alt_text' => 'A room'])
            ->assertCreated()->json('data.id');
        $this->media = Media::findOrFail($id);
        $this->app['auth']->forgetGuards();
    }

    public function test_a_photo_is_found_by_id_with_its_copies(): void
    {
        $this->getJson('/api/v1/public/media/'.$this->media->id)->assertOk()
            ->assertJsonPath('data.url', url("/storage/{$this->media->id}/room.jpg"))
            ->assertJsonPath('data.alt', 'A room')
            ->assertJsonPath('data.mime_type', 'image/jpeg')
            ->assertJsonCount(3, 'data.sizes')
            ->assertJsonPath('data.sizes.0.width', 480);
    }

    public function test_a_photo_is_found_by_the_address_a_page_uses(): void
    {
        $this->getJson('/api/v1/public/media?url='.urlencode(url("/storage/{$this->media->id}/room.jpg")))->assertOk()
            ->assertJsonPath('data.id', $this->media->id);
        $this->getJson('/api/v1/public/media?url=/themes/acme/logo.svg')->assertNotFound();
    }

    public function test_a_file_off_the_public_disk_is_not_found(): void
    {
        $this->media->update(['disk' => 'local']);

        $this->getJson('/api/v1/public/media/'.$this->media->id)->assertNotFound();
    }
}
