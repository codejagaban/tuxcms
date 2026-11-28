<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Only someone who may publish the site decides what is live. Without that
 * permission a new page or post starts as a draft, and an existing one keeps
 * the status it has, so an author's work waits for an editor to publish it.
 */
class PublishersSetStatus implements ValidationRule
{
    /** @param string|null $current the status it has now, or null for a new one */
    public function __construct(private ?string $current) {}

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || request()->user()?->can('publish site')) {
            return;
        }

        $allowed = $this->current ?? 'draft';
        if ($value !== $allowed) {
            $fail($this->current === null
                ? 'Your role can only save drafts. An editor or admin publishes them.'
                : 'Your role cannot change whether this is live. An editor or admin can.');
        }
    }
}
