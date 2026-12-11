<?php

namespace Tests\Feature;

use App\Services\Media\ResponsiveImages;
use App\Support\PublicImage;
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

    public function test_the_api_gets_a_photos_copies_as_full_addresses(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('room.jpg', 1200, 800));
        $gif = $this->upload(UploadedFile::fake()->image('wave.gif', 800, 600));
        $base = url('/storage').'/'.$media->id.'/conversions/room-';

        $this->assertSame([
            'url' => url("/storage/{$media->id}/room.jpg"),
            'alt' => 'A room',
            'sizes' => [
                ['url' => $base.'w480.webp', 'width' => 480],
                ['url' => $base.'w960.webp', 'width' => 960],
                ['url' => $base.'w1600.webp', 'width' => 1200],
            ],
        ], PublicImage::from("/storage/{$media->id}/room.jpg", 'A room'));
        $this->assertSame([], PublicImage::from("/storage/{$gif->id}/wave.gif")['sizes']);
        $this->assertNull(PublicImage::from(null));
    }

    public function test_an_image_with_no_copies_is_left_alone(): void
    {
        $media = $this->upload(UploadedFile::fake()->image('wave.gif', 800, 600));
        $tag = '<img src="/storage/'.$media->id.'/wave.gif" alt="">';

        $this->assertSame($tag, app(ResponsiveImages::class)->apply($tag));
        $this->assertSame('<img src="/storage/999/gone.jpg">', app(ResponsiveImages::class)->apply('<img src="/storage/999/gone.jpg">'));
    }

    public function test_a_theme_picture_gets_a_srcset_of_the_copies_its_theme_ships(): void
    {
        $dir = public_path('themes/srcset-test');
        @mkdir($dir.'/images', 0777, true);
        $write = function (string $name, int $width) use ($dir) {
            $image = imagecreatetruecolor($width, (int) ($width / 2));
            imagewebp($image, $dir.'/images/'.$name);
            imagedestroy($image);
        };
        $write('van.webp', 1200);
        $write('van-w480.webp', 480);
        $write('van-w960.webp', 960);
        $write('plain.webp', 800);

        try {
            $html = app(ResponsiveImages::class)->apply(
                '<img src="/themes/srcset-test/images/van.webp?v=3" alt="Van" loading="lazy">'
                .'<img src="/themes/srcset-test/images/plain.webp" alt="">'
                .'<img src="/themes/srcset-test/images/gone.webp" alt="">'
                .'<img src="/themes/srcset-test/../../.env.webp" alt="">'
            );
        } finally {
            \Illuminate\Support\Facades\File::deleteDirectory($dir);
        }

        $this->assertStringContainsString('<img src="/themes/srcset-test/images/van.webp?v=3" alt="Van" loading="lazy" srcset="/themes/srcset-test/images/van-w480.webp 480w, /themes/srcset-test/images/van-w960.webp 960w, /themes/srcset-test/images/van.webp?v=3 1200w" sizes="auto, 100vw">', $html);
        // With no copies shipped, or no such file, the picture is left as it is.
        $this->assertStringContainsString('<img src="/themes/srcset-test/images/plain.webp" alt="">', $html);
        $this->assertStringContainsString('<img src="/themes/srcset-test/images/gone.webp" alt="">', $html);
        $this->assertStringContainsString('<img src="/themes/srcset-test/../../.env.webp" alt="">', $html);
    }
}
