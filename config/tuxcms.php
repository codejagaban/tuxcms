<?php

return [

    // The overall admin: this account always holds the admin role, passes
    // every permission check, and no other account can change or remove it.
    // See App\Support\Access.
    'owner_email' => env('TUXCMS_OWNER_EMAIL', 'admin@codurou.com'),

    // Who the site's own emails (new enquiries, job applications) come from.
    // Left unset, it is website@ the site's domain, so each site sends as
    // itself. See App\Support\Site::mailFrom().
    'mail_from' => env('MAIL_FROM_ADDRESS'),

    // Whether this install is TuxCMS Cloud, holding many customers' sites.
    // Off, the install has one site, used everywhere. See App\Support\CurrentSite.
    'cloud' => (bool) env('TUXCMS_CLOUD', false),

    // What one site may use in TuxCMS Cloud, so one customer cannot slow or
    // fill the app for the rest. A self-hosted install has no limits. See
    // App\Support\Limits.
    // TuxCMS Cloud's own addresses, both served by this one app: the
    // dashboard (app.tuxcms.com, opening on /admin/) and the API without its
    // /api prefix (api.tuxcms.com/v1/...). Unset, the install answers only
    // on APP_URL, as a self-hosted one does. See App\Http\Middleware\ServeCloudHosts.
    'hosts' => [
        'app' => env('TUXCMS_APP_HOST'),
        'api' => env('TUXCMS_API_HOST'),
    ],

    'limits' => [
        // Requests to the API, the forms included, per site per minute.
        'requests_per_minute' => (int) env('TUXCMS_LIMIT_REQUESTS', 600),
        // Uploads, in megabytes.
        'storage_mb' => (int) env('TUXCMS_LIMIT_STORAGE_MB', 1024),
        'pages' => (int) env('TUXCMS_LIMIT_PAGES', 200),
        'posts' => (int) env('TUXCMS_LIMIT_POSTS', 1000),
    ],

    // TuxCMS Cloud: the Cloudflare Worker in front of the API keeps public
    // answers, and reads each site's cache version from this KV namespace.
    // A change to a site writes a new version, so its kept answers go. Unset,
    // nothing is written. See App\Support\EdgeCache and cloudflare/README.md.
    'edge' => [
        'account' => env('CLOUDFLARE_ACCOUNT_ID'),
        'namespace' => env('CLOUDFLARE_KV_NAMESPACE_ID'),
        'token' => env('CLOUDFLARE_API_TOKEN'),
    ],

    // The control panel that manages every deployment. See App\Support\Fleet.
    'fleet' => [
        // This install's secret, made with `php artisan fleet:key`. The panel
        // signs its requests with it; with none, the panel cannot reach it.
        'key' => env('TUXCMS_FLEET_KEY'),
        // Whether this install is the control panel itself. Only its overall
        // admin sees the Deployments screen.
        'panel' => (bool) env('TUXCMS_FLEET_PANEL', false),
    ],

    // Where new releases come from: the GitHub repository whose latest
    // release (made by bin/publish-release.sh) a site updates to. See
    // App\Services\Fleet\Updater.
    'releases' => [
        'repository' => env('TUXCMS_RELEASE_REPO', 'codejagaban/tuxcms'),
        // The PHP that runs artisan in the new release during an update.
        // Unset, it is /usr/local/bin/php where that exists (cPanel's wrapper,
        // which brings the site's extensions), else the PHP running now.
        'php' => env('TUXCMS_PHP_BINARY'),
    ],

    'pages' => [
        'per_page' => 15,
        // Built-in layouts. Installed themes are added automatically; see
        // App\Support\Site::templates().
        'templates' => ['default', 'landing', 'contact', 'about', 'services', 'blank'],
        'section_types' => [
            'hero', 'text', 'features', 'stats', 'testimonials', 'team',
            'faq', 'cta', 'contact', 'contact_form', 'map',
        ],
    ],

    'media' => [
        'max_file_size' => 10240, // in KB
        'allowed_extensions' => ['jpg', 'jpeg', 'png', 'gif', 'pdf', 'doc', 'docx', 'mp4', 'webm'],
        'collections' => [
            'featured_image',
            'gallery',
            'attachments',
        ],
    ],

    'seo' => [
        'enable_sitemap' => true,
        'enable_schema_markup' => true,
        'default_robots' => 'index, follow',
        'og_image_fallback' => null,
        'twitter_card_type' => 'summary_large_image',
    ],

];
