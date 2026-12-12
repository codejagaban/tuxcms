<?php

namespace App\Http\Requests;

use App\Models\Post;
use App\Rules\PublishersSetStatus;
use App\Support\CurrentSite;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class PostRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $post = $this->route('post');

        return [
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:255', 'alpha_dash', Rule::notIn(Post::RESERVED_SLUGS), Rule::unique('posts', 'slug')->where('site_id', app(CurrentSite::class)->id())->ignore($post)],
            'excerpt' => ['nullable', 'string', 'max:500'],
            'body' => ['nullable', 'string'],
            'cover_image' => ['nullable', 'string', 'max:2048'],
            'cover_image_alt' => ['nullable', 'string', 'max:255'],
            'author_id' => ['nullable', 'integer', 'exists:authors,id'],
            'tags' => ['sometimes', 'array', 'max:20'],
            'tags.*' => ['string', 'max:50', 'distinct:ignore_case'],
            'status' => ['required', Rule::in(['draft', 'published']), new PublishersSetStatus($post?->status)],
            // Back-dated is fine; a later day would mean waiting to publish,
            // and nothing publishes later.
            'published_at' => ['nullable', 'date', 'before:tomorrow'],
            // Sent by the editor when it saves a draft on its own.
            'autosave' => ['sometimes', 'boolean'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:500'],
        ];
    }

    public function messages(): array
    {
        return [
            'slug.not_in' => 'That address is used by the blog itself. Please choose another.',
            'slug.unique' => 'Another post already uses that address.',
        ];
    }
}
