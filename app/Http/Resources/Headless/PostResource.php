<?php

namespace App\Http\Resources\Headless;

use App\Models\Post;
use App\Support\PublicImage;
use App\Support\Site;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A published post as the public API shows it: only what the site itself
 * shows, never drafts, revisions or who made it. The body comes only with a
 * single post, so a listing stays light.
 *
 * @mixin Post
 */
class PostResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'excerpt' => $this->summary(),
            'body' => $this->when($request->routeIs('headless.posts.show', 'headless.preview.post'), fn () => $this->body),
            'cover' => PublicImage::from($this->cover_image, $this->cover_image_alt),
            'tags' => $this->tags->where('type', Post::TAG_TYPE)
                ->map(fn ($tag) => ['name' => $tag->name, 'slug' => $tag->slug])->values()->all(),
            'author' => $this->author ? ['id' => $this->author->id, 'name' => $this->author->name] : null,
            'reading_minutes' => $this->readingMinutes(),
            'path' => $this->path(),
            'url' => Site::url().$this->path(),
            'seo' => [
                'title' => $this->meta_title ?: $this->title,
                'description' => $this->meta_description ?: $this->summary(160),
            ],
            'published_at' => $this->published_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
