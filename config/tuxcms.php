<?php

return [

    // The overall admin: this account always holds the admin role, passes
    // every permission check, and no other account can change or remove it.
    // See App\Support\Access.
    'owner_email' => env('TUXCMS_OWNER_EMAIL', 'admin@codurou.com'),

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
        'allowed_extensions' => ['jpg', 'jpeg', 'png', 'gif', 'pdf', 'doc', 'docx'],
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
