<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Page;
use App\Models\Post;
use App\Support\PreviewLink;
use App\Support\PreviewSites;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * "Preview on site": the address that opens a draft on the site built
 * elsewhere, with a token that works for an hour.
 */
class PreviewLinkController extends Controller
{
    public function page(Request $request, Page $page): JsonResponse
    {
        abort_unless($request->user()->can('edit pages'), 403);

        return $this->link($request, $page->getFullPath());
    }

    public function post(Request $request, Post $post): JsonResponse
    {
        abort_unless($request->user()->can('edit blog'), 403);
        abort_if(blank($post->slug), 422, 'Save the post once so it has a web address, then preview it.');

        return $this->link($request, $post->path());
    }

    /** Opens on the site asked for, if it is one of them, else the first. */
    private function link(Request $request, string $path): JsonResponse
    {
        $site = PreviewSites::pick($request->input('site'));

        if ($site === null) {
            return response()->json(['message' => 'Add your site\'s address under API & webhooks, to preview on it.'], 422);
        }

        return response()->json(['data' => ['url' => PreviewLink::url($site, $path), 'expires_in' => PreviewLink::LIFETIME]]);
    }
}
