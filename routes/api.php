<?php

use App\Http\Controllers\Api\V1\ApiKeyController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AuthorController;
use App\Http\Controllers\Api\V1\Cloud;
use App\Http\Controllers\Api\V1\DeploymentController;
use App\Http\Controllers\Api\V1\EnquiryController;
use App\Http\Controllers\Api\V1\FleetController;
use App\Http\Controllers\Api\V1\FleetSpamController;
use App\Http\Controllers\Api\V1\Headless;
use App\Http\Controllers\Api\V1\InboxController;
use App\Http\Controllers\Api\V1\JobApplicationController;
use App\Http\Controllers\Api\V1\JobPostController;
use App\Http\Controllers\Api\V1\MailSettingController;
use App\Http\Controllers\Api\V1\MediaController;
use App\Http\Controllers\Api\V1\PageController;
use App\Http\Controllers\Api\V1\PostController;
use App\Http\Controllers\Api\V1\PreviewLinkController;
use App\Http\Controllers\Api\V1\SearchController;
use App\Http\Controllers\Api\V1\SectionTypeController;
use App\Http\Controllers\Api\V1\SeoController;
use App\Http\Controllers\Api\V1\SettingController;
use App\Http\Controllers\Api\V1\SiteBuildController;
use App\Http\Controllers\Api\V1\SiteSchemaController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\Api\V1\WaitlistController;
use App\Http\Controllers\Api\V1\WebhookController;
use App\Http\Middleware\ChooseSite;
use App\Http\Middleware\EnsureCloud;
use App\Http\Middleware\EnsureFleetPanel;
use App\Http\Middleware\LimitSiteRequests;
use App\Http\Middleware\VerifyFleetSignature;
use App\Support\CurrentSite;
use App\Support\InboxReads;
use App\Support\Limits;
use App\Support\SpamFilter;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {

    // ── Health ─────────────────────────────────────────────
    Route::get('health', fn () => response()->json(['status' => 'ok', 'version' => '1.0.0']));

    // ── Auth ───────────────────────────────────────────────
    // No public registration — accounts are made with `artisan user:create`.
    // Each account allows five failed tries a minute from one connection
    // (AuthController); this wider limit stops one connection guessing
    // across many accounts.
    // What the sign-in screen offers: in TuxCMS Cloud, signing up.
    Route::get('auth/options', fn () => response()->json(['data' => ['cloud' => CurrentSite::cloud()]]))
        ->middleware('throttle:60,1');
    Route::post('auth/login', [AuthController::class, 'login'])
        ->middleware('throttle:20,1');
    // The one-time code the control panel hands the overall admin.
    Route::post('auth/enter', [FleetController::class, 'enter'])
        ->middleware('throttle:10,1');

    // A new site adding itself to this panel with a one-time join code.
    Route::post('fleet/join', [DeploymentController::class, 'join'])->middleware('throttle:10,1');

    // ── Control panel ──────────────────────────────────────
    // Only requests the panel signs with this install's fleet key get in;
    // see App\Support\Fleet.
    Route::middleware([VerifyFleetSignature::class, 'throttle:30,1'])->group(function () {
        Route::get('fleet/status', [FleetController::class, 'status']);
        Route::post('fleet/entry', [FleetController::class, 'entry']);
        Route::post('fleet/update', [FleetController::class, 'update']);
        // The people who sign in here, managed from the panel by the same
        // rules as the Users screen.
        Route::get('fleet/users', [UserController::class, 'index']);
        Route::post('fleet/users', [UserController::class, 'store']);
        Route::put('fleet/users/{user}', [UserController::class, 'update']);
        Route::delete('fleet/users/{user}', [UserController::class, 'destroy']);
        // What the spam filter holds here, cleared or sent on from the panel.
        Route::get('fleet/spam', [FleetSpamController::class, 'index']);
        Route::post('fleet/spam/delete', [FleetSpamController::class, 'delete']);
        Route::post('fleet/spam/delete-all', [FleetSpamController::class, 'deleteAll']);
        Route::post('fleet/spam/release', [FleetSpamController::class, 'release']);
    });

    // ════════════════════════════════════════════════════════
    // Public reads
    // ════════════════════════════════════════════════════════
    // Open on a self-hosted install; in TuxCMS Cloud the API key names the site.
    Route::middleware(['api.key:open', LimitSiteRequests::class])->group(function () {
        Route::get('pages', [PageController::class, 'index']);
        Route::get('pages/tree', [PageController::class, 'tree']);
        Route::get('pages/homepage', [PageController::class, 'homepage']);
        Route::get('pages/resolve', [PageController::class, 'resolveByPath']);
        Route::get('pages/{slugOrId}', [PageController::class, 'show']);

        Route::get('search', [SearchController::class, 'search']);
    });

    // For a site built elsewhere (Next.js, Astro): published content only,
    // for a request that carries one of the site's API keys. A caller may
    // keep an answer for a minute, then ask again with its ETag and get a
    // short "not modified" when nothing changed.
    Route::prefix('public')->name('headless.')->middleware(['throttle:120,1', 'api.key', LimitSiteRequests::class, 'cache.headers:private;max_age=60;etag'])->group(function () {
        Route::get('site', Headless\SiteController::class)->name('site');
        Route::get('posts', [Headless\PostController::class, 'index'])->name('posts.index');
        Route::get('posts/{slug}', [Headless\PostController::class, 'show'])->name('posts.show');
        Route::get('post-tags', [Headless\PostController::class, 'tags'])->name('posts.tags');
        Route::get('post-authors', [Headless\PostController::class, 'authors'])->name('posts.authors');
        Route::get('jobs', [Headless\JobController::class, 'index'])->name('jobs.index');
        Route::get('jobs/{slug}', [Headless\JobController::class, 'show'])->name('jobs.show');
        Route::get('media', [Headless\MediaController::class, 'lookup'])->name('media.lookup');
        Route::get('media/{id}', [Headless\MediaController::class, 'show'])->whereNumber('id')->name('media.show');
    });
    // Drafts, for the preview key only, which stays on the other site's
    // server. Never kept by a cache: a draft changes with every save.
    Route::prefix('public/preview')->name('headless.preview.')->middleware(['throttle:120,1', 'api.key:preview', LimitSiteRequests::class, 'cache.headers:no_store;private'])->group(function () {
        Route::get('verify', [Headless\PreviewController::class, 'verify'])->name('verify');
        Route::get('pages', [Headless\PreviewController::class, 'page'])->name('page');
        Route::get('posts/{slug}', [Headless\PreviewController::class, 'post'])->name('post');
    });
    Route::middleware(['api.key:open', LimitSiteRequests::class])->group(function () {
        // Signed proof that a form page was opened; see App\Support\SpamFilter.
        Route::get('form-token', fn () => response()->json(['token' => SpamFilter::issueToken()])
            ->header('Cache-Control', 'no-store'))
            ->middleware('throttle:30,1');
        Route::post('job-applications', [JobApplicationController::class, 'store'])
            ->middleware('throttle:5,1');
        Route::post('enquiries', [EnquiryController::class, 'store'])
            ->middleware('throttle:5,1');
        // The waitlist form, on a site whose theme has one.
        Route::post('waitlist', [WaitlistController::class, 'store'])
            ->middleware('throttle:5,1');
    });

    // ════════════════════════════════════════════════════════
    // The signed-in account, before any site: who am I, signing out, and in
    // TuxCMS Cloud making a site or joining one.
    // ════════════════════════════════════════════════════════
    Route::middleware(['auth:sanctum', ChooseSite::class.':optional'])->group(function () {
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::get('auth/me', [AuthController::class, 'me']);

        Route::middleware(EnsureCloud::class)->group(function () {
            Route::post('auth/verify/resend', [Cloud\SignUpController::class, 'resend'])->middleware('throttle:3,1');
            Route::post('sites', [Cloud\SiteController::class, 'store'])->middleware('throttle:10,1');
            Route::put('auth/site', [Cloud\SiteController::class, 'choose']);
            Route::post('invites/{token}/accept', [Cloud\InviteController::class, 'accept'])->middleware('throttle:10,1');
        });
    });

    // Signing up for TuxCMS Cloud, and what an invitation is for.
    Route::middleware(EnsureCloud::class)->group(function () {
        Route::post('auth/register', [Cloud\SignUpController::class, 'register'])->middleware('throttle:5,1');
        Route::get('auth/verify/{user}/{hash}', [Cloud\SignUpController::class, 'verify'])
            ->middleware(['signed', 'throttle:10,1'])->name('cloud.verify');
        Route::get('invites/{token}', [Cloud\InviteController::class, 'show'])->middleware('throttle:20,1');
    });

    // ════════════════════════════════════════════════════════
    // Authenticated management
    // ════════════════════════════════════════════════════════
    Route::middleware(['auth:sanctum', ChooseSite::class])->group(function () {
        // Every signed-in account may read what the dashboard shows, except the
        // inbox, which holds people's details. Every change needs its
        // permission; see App\Support\Access for who holds which.
        // Pages
        Route::middleware('can:edit pages')->group(function () {
            Route::post('pages', [PageController::class, 'store']);
            Route::get('pages/{page}/revisions', [PageController::class, 'revisions']);
            Route::get('pages/{page}/preview', [PageController::class, 'preview']);
            Route::put('pages/{page}', [PageController::class, 'update']);
            Route::delete('pages/{page}', [PageController::class, 'destroy']);
            Route::put('pages/{page}/seo', [SeoController::class, 'update']);
            // The section types a page may hold, and their fields, for its template.
            Route::get('section-types', [SectionTypeController::class, 'index']);
        });
        Route::get('pages/{page}/seo', [SeoController::class, 'show']);

        // Jobs
        Route::get('jobs', [JobPostController::class, 'index']);
        Route::get('jobs/{job}', [JobPostController::class, 'show']);
        Route::middleware('can:manage jobs')->group(function () {
            Route::post('jobs', [JobPostController::class, 'store']);
            Route::put('jobs/{job}', [JobPostController::class, 'update']);
            Route::delete('jobs/{job}', [JobPostController::class, 'destroy']);
        });

        // The inbox: enquiries and job applications.
        Route::middleware('can:read inbox')->group(function () {
            Route::get('inbox/counts', [InboxController::class, 'counts']);
            Route::post('inbox/{box}/seen', [InboxController::class, 'seen'])
                ->whereIn('box', InboxController::BOXES);
            Route::match(['post', 'delete'], 'inbox/{box}/{id}/read', [InboxController::class, 'read'])
                ->whereIn('box', InboxReads::BOXES)->whereNumber('id');
            Route::get('job-applications', [JobApplicationController::class, 'index']);
            Route::get('job-applications/{application}/cv', [JobApplicationController::class, 'download']);
            Route::get('enquiries', [EnquiryController::class, 'index']);
            Route::get('enquiry-kinds', [EnquiryController::class, 'kinds']);
            // Held by the spam filter by mistake: send it on.
            Route::post('enquiries/{enquiry}/release', [EnquiryController::class, 'release']);
            Route::post('job-applications/{application}/release', [JobApplicationController::class, 'release']);
            // Spam, or anything else not worth keeping: gone now, not in 30 days.
            Route::post('enquiries/delete', [EnquiryController::class, 'destroyMany']);
            Route::delete('enquiries/held', [EnquiryController::class, 'destroyHeld']);
            Route::delete('enquiries/{enquiry}', [EnquiryController::class, 'destroy']);
            Route::post('job-applications/delete', [JobApplicationController::class, 'destroyMany']);
            Route::delete('job-applications/held', [JobApplicationController::class, 'destroyHeld']);
            Route::delete('job-applications/{application}', [JobApplicationController::class, 'destroy']);

            // The waitlist: who has joined, and the list as a file.
            Route::get('waitlist', [WaitlistController::class, 'index']);
            Route::get('waitlist/export', [WaitlistController::class, 'export']);
            Route::post('waitlist/delete', [WaitlistController::class, 'destroyMany']);
            Route::delete('waitlist/held', [WaitlistController::class, 'destroyHeld']);
            Route::post('waitlist/{signup}/release', [WaitlistController::class, 'release'])->whereNumber('signup');
            Route::delete('waitlist/{signup}', [WaitlistController::class, 'destroy'])->whereNumber('signup');
        });

        // Blog
        Route::get('posts', [PostController::class, 'index']);
        Route::get('post-tags', [PostController::class, 'tags']);
        Route::get('post-authors', [AuthorController::class, 'index']);
        Route::get('posts/{post}', [PostController::class, 'show']);
        Route::get('posts/{post}/revisions', [PostController::class, 'revisions']);
        Route::middleware('can:edit blog')->group(function () {
            Route::post('post-authors', [AuthorController::class, 'store']);
            Route::put('post-authors/{author}', [AuthorController::class, 'update']);
            Route::delete('post-authors/{author}', [AuthorController::class, 'destroy']);
            Route::put('post-tags/{slug}', [PostController::class, 'renameTag']);
            Route::delete('post-tags/{slug}', [PostController::class, 'deleteTag']);
            // The post as the site would show it, from the editor's unsaved form.
            Route::post('posts/preview', [PostController::class, 'preview']);
            Route::post('posts', [PostController::class, 'store']);
            Route::put('posts/{post}', [PostController::class, 'update']);
            Route::delete('posts/{post}', [PostController::class, 'destroy']);
        });

        // Settings
        Route::get('settings', [SettingController::class, 'index']);
        Route::get('settings/grouped', [SettingController::class, 'getGrouped']);
        Route::get('theme-settings', [SettingController::class, 'themeSettings']);
        Route::get('settings/{key}', [SettingController::class, 'show']);
        // "Preview on site": a link that opens a draft on the site built elsewhere.
        Route::post('pages/{page}/preview-link', [PreviewLinkController::class, 'page']);
        Route::post('posts/{post}/preview-link', [PreviewLinkController::class, 'post']);

        // The site's own section types and enquiry kinds; see App\Support\SiteSchema.
        Route::get('site/schema', [SiteSchemaController::class, 'show']);

        Route::middleware('can:manage settings')->group(function () {
            Route::put('site/schema', [SiteSchemaController::class, 'update']);
            Route::put('settings', [SettingController::class, 'updateMany']);
            Route::post('settings', [SettingController::class, 'store']);
            Route::put('settings/{key}', [SettingController::class, 'update']);
            Route::delete('settings/{key}', [SettingController::class, 'destroy']);
            // The mailbox form emails are sent through; its password never comes back out.
            // The site's own mailbox. In the cloud every site sends from TuxCMS.
            Route::middleware(EnsureCloud::class.':off')->group(function () {
                Route::get('mail-settings', [MailSettingController::class, 'show']);
                Route::put('mail-settings', [MailSettingController::class, 'update']);
                Route::delete('mail-settings', [MailSettingController::class, 'destroy']);
                Route::post('mail-settings/test', [MailSettingController::class, 'test'])->middleware('throttle:5,1');
            });
            // The keys sites built elsewhere read content with.
            Route::get('api-keys', [ApiKeyController::class, 'index']);
            // A new preview key, shown once; the one before stops working.
            Route::post('api-keys/preview', [ApiKeyController::class, 'replacePreview'])->middleware('throttle:10,1');
            Route::put('api-keys/preview-sites', [ApiKeyController::class, 'updatePreviewSites']);
            // The addresses Publish calls so sites built elsewhere rebuild.
            Route::get('webhooks', [WebhookController::class, 'index']);
            Route::post('webhooks', [WebhookController::class, 'store']);
            Route::put('webhooks/{webhook}', [WebhookController::class, 'update']);
            Route::delete('webhooks/{webhook}', [WebhookController::class, 'destroy']);
            Route::post('webhooks/{webhook}/test', [WebhookController::class, 'test'])->middleware('throttle:10,1');
        });

        // Media
        Route::get('media', [MediaController::class, 'index']);
        Route::get('media/{media}', [MediaController::class, 'show']);
        Route::middleware('can:manage media')->group(function () {
            Route::post('media', [MediaController::class, 'uploadToModel']);
            Route::delete('media/{media}', [MediaController::class, 'destroy']);
        });

        // Publishing — regenerates the static site. Not in the cloud, where
        // each site is built elsewhere from the API.
        Route::middleware(EnsureCloud::class.':off')->group(function () {
            Route::get('site/status', [SiteBuildController::class, 'status']);
            Route::post('site/publish', [SiteBuildController::class, 'store'])
                ->middleware(['can:publish site', 'throttle:10,1']);
        });

        // TuxCMS Cloud: inviting people, and exporting or deleting the site.
        Route::middleware(EnsureCloud::class)->group(function () {
            Route::middleware('can:manage users')->group(function () {
                Route::get('site/invites', [Cloud\InviteController::class, 'index']);
                Route::post('site/invites', [Cloud\InviteController::class, 'store'])->middleware('throttle:20,1');
                Route::delete('site/invites/{invite}', [Cloud\InviteController::class, 'destroy']);
            });
            Route::get('site/export', [Cloud\SiteController::class, 'export'])->middleware('throttle:5,1');
            Route::get('site/usage', fn () => response()->json(['data' => Limits::usage()]));
            Route::delete('site', [Cloud\SiteController::class, 'destroy']);
        });

        // The people who sign in, and their roles.
        Route::middleware('can:manage users')->group(function () {
            Route::get('users', [UserController::class, 'index']);
            Route::post('users', [UserController::class, 'store']);
            Route::put('users/{user}', [UserController::class, 'update']);
            Route::delete('users/{user}', [UserController::class, 'destroy']);
        });

        // The control panel: every deployment of TuxCMS. Only on the install
        // that is the panel, and only for its overall admin.
        Route::middleware([EnsureCloud::class.':off', EnsureFleetPanel::class])->group(function () {
            Route::get('deployments', [DeploymentController::class, 'index']);
            Route::post('deployments', [DeploymentController::class, 'store']);
            Route::post('deployments/check', [DeploymentController::class, 'checkAll']);
            Route::post('deployments/join-code', [DeploymentController::class, 'joinCode']);
            // Updates: the panel's own, and each site's.
            Route::post('deployments/self-update', [DeploymentController::class, 'selfUpdate']);
            // Every site that is behind, and then the panel, in one go.
            Route::post('deployments/upgrade', [DeploymentController::class, 'upgradeAll'])->middleware('throttle:5,1');
            Route::post('deployments/{deployment}/upgrade', [DeploymentController::class, 'upgrade'])->middleware('throttle:10,1');
            // Everyone who signs in, on this panel and on every site.
            Route::get('deployments/people', [DeploymentController::class, 'everyone']);
            // Held spam on every site, cleared or sent on from here.
            Route::get('deployments/spam', [DeploymentController::class, 'spam']);
            Route::post('deployments/spam/delete', [DeploymentController::class, 'deleteSpam']);
            Route::post('deployments/spam/delete-all', [DeploymentController::class, 'deleteAllSpam']);
            Route::post('deployments/spam/release', [DeploymentController::class, 'releaseSpam']);
            Route::put('deployments/{deployment}', [DeploymentController::class, 'update']);
            Route::delete('deployments/{deployment}', [DeploymentController::class, 'destroy']);
            Route::post('deployments/{deployment}/check', [DeploymentController::class, 'check']);
            Route::post('deployments/{deployment}/enter', [DeploymentController::class, 'enter'])->middleware('throttle:20,1');
            // The people who sign in to that site.
            Route::get('deployments/{deployment}/users', [DeploymentController::class, 'people']);
            Route::post('deployments/{deployment}/users', [DeploymentController::class, 'people']);
            Route::put('deployments/{deployment}/users/{person}', [DeploymentController::class, 'people'])->whereNumber('person');
            Route::delete('deployments/{deployment}/users/{person}', [DeploymentController::class, 'people'])->whereNumber('person');
        });
    });
});
