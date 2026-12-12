<?php

namespace App\Providers;

use App\Models\Page;
use App\Observers\PageObserver;
use App\Support\Access;
use App\Support\CurrentSite;
use App\Support\OutgoingMail;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Which site this request or job works on. Scoped, so each queued job
        // starts without the previous one's site.
        $this->app->scoped(CurrentSite::class);

        // Send through the mailbox saved in the dashboard, when there is one.
        $this->app->afterResolving('mail.manager', fn () => OutgoingMail::apply());
    }

    public function boot(): void
    {
        Page::observe(PageObserver::class);

        // The overall admin passes every check, whatever happens to its role.
        Gate::before(fn ($user) => Access::isOwner($user) ? true : null);

        // Pages bind by slug for pretty public URLs, but the management
        // endpoints (PUT/DELETE /pages/{page}) are called with a numeric id.
        // Resolve {page} by id when numeric, otherwise by slug.
        Route::bind('page', function ($value) {
            $query = is_numeric($value)
                ? Page::where('id', $value)
                : Page::where('slug', $value);

            return $query->firstOrFail();
        });
    }
}
