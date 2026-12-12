<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Author;
use App\Support\CurrentSite;
use App\Support\PublishState;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;

/**
 * The names blog posts are written under. An author is only a name; the
 * editor picks one for each post, or adds a new one as they write.
 */
class AuthorController extends Controller
{
    /** Every author, by name, with how many posts carry it. */
    public function index(): JsonResponse
    {
        return response()->json(['data' => Author::query()
            ->withCount('posts')
            ->orderBy('name')
            ->get()
            ->map(fn (Author $author) => $this->shape($author))]);
    }

    /** Add an author. A name already on the list gives back that author. */
    public function store(Request $request): JsonResponse
    {
        $name = $this->name($request);
        $author = Author::whereRaw('lower(name) = ?', [mb_strtolower($name)])->first();

        if ($author) {
            return response()->json(['data' => $this->shape($author->loadCount('posts'))]);
        }

        return response()->json(['data' => $this->shape(Author::create(['name' => $name])->loadCount('posts'))], 201);
    }

    /** Rename an author, which changes the name on every one of their posts. */
    public function update(Request $request, Author $author): JsonResponse
    {
        $name = $this->name($request, $author);
        $author->update(['name' => $name]);
        PublishState::markChanged('posts');

        return response()->json(['data' => $this->shape($author->loadCount('posts'))]);
    }

    /** Remove an author. Their posts stay, with no author. */
    public function destroy(Author $author): Response
    {
        $author->delete();
        PublishState::markChanged('posts');

        return response()->noContent();
    }

    private function name(Request $request, ?Author $author = null): string
    {
        $request->merge(['name' => trim(preg_replace('/\s+/', ' ', (string) $request->input('name')))]);

        return $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('authors', 'name')->where('site_id', app(CurrentSite::class)->id())->ignore($author)],
        ], [
            'name.unique' => 'There is already an author with that name.',
        ])['name'];
    }

    /** @return array{id: int, name: string, posts_count: int} */
    private function shape(Author $author): array
    {
        return ['id' => $author->id, 'name' => $author->name, 'posts_count' => (int) $author->posts_count];
    }
}
