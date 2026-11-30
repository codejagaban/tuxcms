<?php

namespace Tests\Feature;

use App\Services\Media\ResponsiveImages;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Tests\TestCase;

class ResponsiveImagesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Sanctum::actingAs($this->editor());
    }

    private function upload(UploadedFile $file): Media
    {
        $id = $this->postJson('/api/v1/media', ['file' => $file])->assertCreated()->json('data.id');

        return Media::findOrFail($id);
    }

    public function test_an_uploaded_photo_gets_smaller_webp_copies_never_enlarged(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('room.jpg', 1200, 800));

        $this->assertSame(['w480', 'w960', 'w1600'], array_keys(array_filter($media->generated_conversions)));
        $this->assertSame([480, 320], array_slice(getimagesize($media->getPath('w480')), 0, 2));
        $this->assertSame([960, 640], array_slice(getimagesize($media->getPath('w960')), 0, 2));
        // Past the original's own width there is one copy, at that width.
        $this->assertSame([1200, 800], array_slice(getimagesize($media->getPath('w1600')), 0, 2));
        $this->assertSame('image/webp', getimagesize($media->getPath('w480'))['mime']);
    }

    public function test_a_gif_keeps_only_its_original(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('wave.gif', 800, 600));

        $this->assertSame([], array_filter($media->generated_conversions ?? []));
    }

    public function test_built_images_of_uploads_get_a_srcset_of_the_copies(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('room.jpg', 1200, 800));
        $src = "/storage/{$media->id}/room.jpg";

        $html = app(ResponsiveImages::class)->apply(
            '<p><img src="'.$src.'" alt="Room" loading="lazy"></p>'
            .'<img src="'.url($src).'" alt="Hero">'
            .'<img src="https://elsewhere.example/storage/'.$media->id.'/room.jpg" alt="">'
            .'<img src="'.$src.'" srcset="/mine.webp 100w" alt="">'
            .'<img src="/themes/shopfront/media/logo.svg" alt="">'
        );

        $copies = "{$media->id}/conversions/room-w480.webp 480w, /storage/{$media->id}/conversions/room-w960.webp 960w, /storage/{$media->id}/conversions/room-w1600.webp 1200w";
        $this->assertStringContainsString('<img src="'.$src.'" alt="Room" loading="lazy" srcset="/storage/'.$copies.'" sizes="auto, 100vw">', $html);
        $this->assertStringContainsString('alt="Hero" srcset="'.url('/storage').'/'.$media->id.'/conversions/room-w480.webp 480w', $html);
        $this->assertStringContainsString('sizes="100vw"', $html);
        // Another site's upload, an image that has its own srcset and a theme file are left as they are.
        $this->assertStringContainsString('<img src="https://elsewhere.example/storage/'.$media->id.'/room.jpg" alt="">', $html);
        $this->assertStringContainsString('<img src="'.$src.'" srcset="/mine.webp 100w" alt="">', $html);
        $this->assertStringContainsString('<img src="/themes/shopfront/media/logo.svg" alt="">', $html);
    }

    public function test_an_image_with_no_copies_is_left_alone(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('wave.gif', 800, 600));
        $tag = '<img src="/storage/'.$media->id.'/wave.gif" alt="">';

        $this->assertSame($tag, app(ResponsiveImages::class)->apply($tag));
        $this->assertSame('<img src="/storage/999/gone.jpg">', app(ResponsiveImages::class)->apply('<img src="/storage/999/gone.jpg">'));
    }
}
