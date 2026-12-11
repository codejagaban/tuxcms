<?php

namespace App\Http\Controllers\Api\V1\Headless;

use App\Http\Controllers\Controller;
use App\Http\Resources\Headless\PostResource;
use App\Models\Author;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The blog for a site built elsewhere: published posts only, newest first,
 * with the tags and authors that have something published.
 */
class PostController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = Post::published()->with(['tags', 'author'])
            ->orderByDesc('published_at')->orderByDesc('id');

        if ($tag = $request->string('tag')->trim()->value()) {
            $query->whereHas('tags', fn ($q) => $q->where('type', Post::TAG_TYPE)->where('slug->'.app()->getLocale(), $tag));
        }
        if ($author = $request->integer('author')) {
            $query->where('author_id', $author);
        }
        if ($search = $request->string('search')->trim()->value()) {
            $query->where(fn ($q) => $q->where('title', 'like', "%{$search}%")->orWhere('excerpt', 'like', "%{$search}%"));
        }

        $posts = $query->paginate(min(max($request->integer('per_page', Post::PER_PAGE), 1), 50));

        return response()->json([
            'data' => PostResource::collection($posts->getCollection()),
            'meta' => [
                'current_page' => $posts->currentPage(),
                'last_page' => $posts->lastPage(),
                'per_page' => $posts->perPage(),
                'total' => $posts->total(),
            ],
        ]);
    }

    public function show(string $slug): JsonResponse
    {
        $post = Post::published()->with(['tags', 'author'])->where('slug', $slug)->firstOrFail();

        return response()->json(['data' => new PostResource($post)]);
    }

    /** Tags on at least one published post, with how many, by name. */
    public function tags(): JsonResponse
    {
        $tags = Post::published()->with('tags')->get()
            ->flatMap(fn (Post $post) => $post->tags->where('type', Post::TAG_TYPE))
            ->groupBy('slug')
            ->map(fn ($same) => ['name' => $same->first()->name, 'slug' => $same->first()->slug, 'posts_count' => $same->count()])
            ->sortBy('name', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();

        return response()->json(['data' => $tags]);
    }

    /** Authors with at least one published post, with how many, by name. */
    public function authors(): JsonResponse
    {
        $authors = Author::whereHas('posts', fn ($q) => $q->published())
            ->withCount(['posts' => fn ($q) => $q->published()])
            ->orderBy('name')
            ->get()
            ->map(fn (Author $author) => ['id' => $author->id, 'name' => $author->name, 'posts_count' => $author->posts_count]);

        return response()->json(['data' => $authors]);
    }
}
