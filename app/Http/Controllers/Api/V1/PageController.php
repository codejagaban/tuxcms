<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\StorePageRequest;
use App\Http\Requests\UpdatePageRequest;
use App\Http\Resources\PageResource;
use App\Models\Page;
use App\Services\Content\PageRevisionService;
use App\Services\Site\SiteBuilder;
use App\Support\Limits;
use App\Support\Preview;
use App\Support\PublishState;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Spatie\QueryBuilder\AllowedFilter;
use Spatie\QueryBuilder\QueryBuilder;

class PageController extends Controller
{
    public function __construct(private readonly PageRevisionService $revisions) {}

    /**
     * Read routes are public so the site can be built and previewed without a
     * token, but an authenticated editor must still see drafts. These routes
     * carry no auth middleware, so $request->user() is always null — the
     * Sanctum guard has to be asked directly.
     */
    private function isEditor(Request $request): bool
    {
        return (bool) ($request->user() ?: Auth::guard('sanctum')->user());
    }

    /**
     * List all published pages (public) or all pages (authenticated).
     */
    public function index(Request $request): JsonResponse
    {
        $query = QueryBuilder::for(Page::class)
            ->allowedFilters([
                AllowedFilter::exact('status'),
                AllowedFilter::exact('template'),
                AllowedFilter::exact('parent_id'),
                AllowedFilter::exact('is_homepage'),
                'title',
            ])
            ->allowedSorts(['title', 'order', 'created_at', 'updated_at', 'published_at'])
            ->allowedIncludes(['sections', 'seo', 'author', 'children', 'parent', 'media'])
            // The listing shows an author column, so load it by default rather
            // than relying on the caller to request the include.
            ->with('author')
            ->defaultSort('order');

        // Search by title or slug
        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('title', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%");
            });
        }

        // Public requests only see published pages
        if (! $this->isEditor($request)) {
            $query->published();
        }

        $perPage = min(max((int) $request->input('per_page', 15), 1), 100);
        $pages = $query->paginate($perPage);

        return response()->json([
            'data' => PageResource::collection($pages),
            'meta' => [
                'current_page' => $pages->currentPage(),
                'last_page' => $pages->lastPage(),
                'per_page' => $pages->perPage(),
                'total' => $pages->total(),
            ],
        ]);
    }

    /**
     * Get a single page by slug or ID.
     */
    public function show(Request $request, string $slugOrId): JsonResponse
    {
        // Authenticated editors need every section (including hidden ones) so a
        // save doesn't silently drop them; public visitors only see visible.
        $query = Page::with(['sections' => function ($q) use ($request) {
            if (! $this->isEditor($request)) {
                $q->visible();
            }
            $q->orderBy('order');
        }, 'seo', 'author', 'children', 'media']);

        if (is_numeric($slugOrId)) {
            $page = $query->findOrFail($slugOrId);
        } else {
            $page = $query->where('slug', $slugOrId)->firstOrFail();
        }

        // Non-authenticated users can only view published pages
        if (! $this->isEditor($request) && ! $page->isPublished()) {
            abort(404);
        }

        return response()->json([
            'data' => new PageResource($page),
        ]);
    }

    /**
     * Resolve a page by its full URL path (e.g., /services/web-development).
     */
    public function resolveByPath(Request $request): JsonResponse
    {
        $path = trim($request->input('path', ''), '/');

        if ($path === '') {
            $query = Page::where('is_homepage', true);

            if (! $this->isEditor($request)) {
                $query->published();
            }

            $page = $query->firstOrFail();
            $page->load(['sections' => fn ($q) => $q->when(
                ! $this->isEditor($request),
                fn ($visible) => $visible->visible()
            )->orderBy('order'), 'seo', 'author', 'children', 'media']);

            return response()->json(['data' => new PageResource($page)]);
        }

        $segments = explode('/', $path);

        $page = null;
        $parentId = null;

        foreach ($segments as $slug) {
            $query = Page::where('slug', $slug);

            if ($parentId === null) {
                $query->whereNull('parent_id');
            } else {
                $query->where('parent_id', $parentId);
            }

            $page = $query->first();

            if (! $page) {
                abort(404, 'Page not found for path: /'.$path);
            }

            $parentId = $page->id;
        }

        $page->load(['sections' => function ($q) use ($request) {
            if (! $this->isEditor($request)) {
                $q->visible();
            }
            $q->orderBy('order');
        }, 'seo', 'author', 'children', 'media']);

        if (! $this->isEditor($request) && ! $page->isPublished()) {
            abort(404);
        }

        return response()->json([
            'data' => new PageResource($page),
        ]);
    }

    /**
     * Get the page tree structure (all pages nested).
     */
    public function tree(Request $request): JsonResponse
    {
        $query = Page::query()
            ->orderBy('order')
            ->orderBy('title');

        if (! $this->isEditor($request)) {
            $query->published();
        }

        $byParent = $query->get()->groupBy('parent_id');

        $buildLevel = function ($parentId) use (&$buildLevel, $byParent) {
            return $byParent->get($parentId, collect())
                ->each(fn (Page $page) => $page->setRelation('children', $buildLevel($page->id)))
                ->values();
        };

        $pages = $buildLevel(null);

        return response()->json([
            'data' => PageResource::collection($pages),
        ]);
    }

    /**
     * Get the homepage.
     */
    public function homepage(): JsonResponse
    {
        $page = Page::where('is_homepage', true)
            ->published()
            ->with(['sections' => function ($q) {
                $q->visible()->orderBy('order');
            }, 'seo', 'media'])
            ->firstOrFail();

        return response()->json([
            'data' => new PageResource($page),
        ]);
    }

    /**
     * Create a new page.
     */
    public function store(StorePageRequest $request): JsonResponse
    {
        Limits::checkAnother('pages');

        $page = Page::create([
            ...$request->validated(),
            'author_id' => $request->user()->id,
        ]);

        // Handle sections if provided
        if ($request->has('sections')) {
            foreach ($request->input('sections') as $index => $sectionData) {
                $page->sections()->create([
                    ...$sectionData,
                    'order' => $sectionData['order'] ?? $index,
                ]);
            }
        }

        // Handle SEO if provided
        if ($request->has('seo')) {
            $page->seo()->create($request->input('seo'));
        }

        $page->load(['sections', 'seo', 'author']);
        PublishState::markChanged('pages');

        return response()->json([
            'data' => new PageResource($page),
            'message' => 'Page created successfully.',
        ], 201);
    }

    /**
     * Update an existing page.
     */
    public function update(UpdatePageRequest $request, Page $page): JsonResponse
    {
        DB::transaction(function () use ($request, $page) {
            $before = $this->revisions->snapshot($page);
            $page->update($request->validated());

            if ($request->has('sections')) {
                $this->syncSections($page, $request->input('sections'));
            }

            if ($request->has('seo')) {
                $page->seo()->updateOrCreate([], $request->input('seo'));
            }

            $page->unsetRelation('sections')->unsetRelation('seo')->refresh();
            $after = $this->revisions->snapshot($page);
            if ($before !== $after) {
                $this->revisions->captureSnapshot($page, $before, $request->user());
            }
        });

        $page->load(['sections', 'seo', 'author']);
        PublishState::markChanged('pages');

        return response()->json([
            'data' => new PageResource($page),
            'message' => 'Page updated successfully.',
        ]);
    }

    /**
     * The page as its theme renders it, for the editor's preview. Rendered
     * with the field markers on, so the editor knows which element shows
     * which field, and marked so the theme can tell it is being edited.
     * Never indexed.
     */
    public function preview(Page $page, SiteBuilder $builder): Response
    {
        $html = Preview::during(fn () => $builder->renderPage($page));
        $html = preg_replace('/<html\b/', '<html data-tuxcms-preview', $html, 1);

        return response($html)
            ->header('Content-Type', 'text/html; charset=UTF-8')
            ->header('X-Robots-Tag', 'noindex, nofollow')
            ->header('Cache-Control', 'no-store');
    }

    /** Recent recoverable states, newest first. */
    public function revisions(Page $page): JsonResponse
    {
        $revisions = $page->revisions()
            ->with('user:id,name')
            ->latest('id')
            ->limit(30)
            ->get()
            ->map(fn ($revision) => [
                'id' => $revision->id,
                'created_at' => $revision->created_at->toIso8601String(),
                'author' => $revision->user?->name,
                'snapshot' => $revision->snapshot,
            ]);

        return response()->json(['data' => $revisions]);
    }

    /**
     * Reconcile a page's sections against the incoming list.
     *
     * Matches on section id so existing rows are updated in place. The previous
     * delete-and-recreate approach churned ids on every save and — because a
     * mass delete fires no model events — left every attached media file
     * orphaned in storage, pointing at a section that no longer existed.
     *
     * @param  array<int, array<string, mixed>>  $incoming
     */
    private function syncSections(Page $page, array $incoming): void
    {
        $existing = $page->sections()->get()->keyBy('id');
        $keptIds = [];

        foreach ($incoming as $index => $data) {
            $attributes = [
                'key' => $data['key'] ?? null,
                'type' => $data['type'] ?? 'text',
                'title' => $data['title'] ?? null,
                'content' => $data['content'] ?? null,
                'data' => $data['data'] ?? null,
                'order' => $data['order'] ?? $index,
                'is_visible' => $data['is_visible'] ?? true,
            ];

            // Only reuse an id that genuinely belongs to this page — a client
            // must not be able to hijack another page's section by id.
            $section = isset($data['id']) ? $existing->get($data['id']) : null;

            if ($section) {
                $section->update($attributes);
            } else {
                $section = $page->sections()->create($attributes);
            }

            $keptIds[] = $section->id;
        }

        // Delete as models, not via a mass delete, so media-library's deleting
        // hook runs and the section's files are removed with it.
        $existing->except($keptIds)->each->delete();
    }

    /**
     * Delete a page (soft delete).
     */
    public function destroy(Page $page): JsonResponse
    {
        // A site always needs a front page. While there are other pages, the
        // homepage can only go once another page has taken its place.
        if ($page->is_homepage && Page::whereKeyNot($page->id)->exists()) {
            return response()->json([
                'message' => 'This is the homepage. Make another page the homepage first, then delete this one.',
            ], 422);
        }

        $page->delete();
        PublishState::markChanged('pages');

        return response()->json([
            'message' => 'Page deleted successfully.',
        ]);
    }
}
