<?php

namespace App\Http\Controllers\Api\V1\Headless;

use App\Http\Controllers\Controller;
use App\Http\Resources\Headless\PostResource;
use App\Http\Resources\PageResource;
use App\Models\Page;
use App\Models\Post;
use App\Support\PreviewLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Drafts, for a site built elsewhere showing an editor what is not published
 * yet. Every route here takes only the preview key, which stays on that
 * site's server.
 */
class PreviewController extends Controller
{
    /**
     * Checks a "Preview on site" token before the other site switches on
     * draft mode, and says which path it was made for.
     */
    public function verify(Request $request): JsonResponse
    {
        $path = PreviewLink::verify($request->query('token'));

        if ($path === null) {
            return response()->json(['message' => 'This preview link is not valid or has expired. Open it again from the editor.'], 403);
        }

        return response()->json(['data' => ['path' => $path]]);
    }

    /** A page by its path, whatever its status, as it would show if published. */
    public function page(Request $request): JsonResponse
    {
        $path = trim((string) $request->query('path', ''), '/');

        if ($path === '') {
            $page = Page::where('is_homepage', true)->firstOrFail();
        } else {
            $page = null;
            $parentId = null;
            foreach (explode('/', $path) as $slug) {
                $page = Page::where('slug', $slug)->where('parent_id', $parentId)->first();
                abort_if(! $page, 404, 'No page at /'.$path);
                $parentId = $page->id;
            }
        }

        $page->load(['sections' => fn ($q) => $q->visible()->orderBy('order'), 'seo', 'author', 'children', 'media']);

        return response()->json(['data' => new PageResource($page)]);
    }

    /** A post by its address name, whatever its status, with its body. */
    public function post(string $slug): JsonResponse
    {
        $post = Post::with(['tags', 'author'])->where('slug', $slug)->firstOrFail();

        return response()->json(['data' => (new PostResource($post))->toArray(request()) + ['status' => $post->status]]);
    }
}
