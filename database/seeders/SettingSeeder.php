<?php

namespace Database\Seeders;

use App\Models\Setting;
use Illuminate\Database\Seeder;

class SettingSeeder extends Seeder
{
    public function run(): void
    {
        // Values are stored as scalars. Setting::getString() unwraps legacy
        // array-wrapped values defensively, but new data should be flat.
        $settings = [
            // Site
            ['key' => 'site_name', 'value' => 'TuxCMS Site', 'group' => 'site'],
            ['key' => 'site_tagline', 'value' => '', 'group' => 'site'],
            ['key' => 'site_description', 'value' => 'A business website built with TuxCMS.', 'group' => 'site'],
            ['key' => 'site_url', 'value' => config('app.url'), 'group' => 'site'],
            ['key' => 'site_logo', 'value' => '', 'group' => 'site'],

            // SEO
            ['key' => 'meta_keywords', 'value' => '', 'group' => 'seo'],
            ['key' => 'default_og_image', 'value' => '', 'group' => 'seo'],
            ['key' => 'google_analytics_id', 'value' => '', 'group' => 'seo'],
            ['key' => 'google_site_verification', 'value' => '', 'group' => 'seo'],
            ['key' => 'robots_extra', 'value' => '', 'group' => 'seo'],
            ['key' => 'site_noindex', 'value' => '', 'group' => 'seo'],

            // Forms send to the CMS's own inbox. Web3Forms is used instead
            // only once it is switched on and given a key.
            ['key' => 'forms_use_web3forms', 'value' => '', 'group' => 'forms'],
            ['key' => 'web3forms_access_key', 'value' => '', 'group' => 'forms'],

            // Social
            ['key' => 'social_facebook', 'value' => '', 'group' => 'social'],
            ['key' => 'social_twitter', 'value' => '', 'group' => 'social'],
            ['key' => 'social_instagram', 'value' => '', 'group' => 'social'],
            ['key' => 'social_linkedin', 'value' => '', 'group' => 'social'],

            // Contact
            ['key' => 'contact_email', 'value' => config('mail.from.address'), 'group' => 'contact'],
            ['key' => 'contact_phone', 'value' => '', 'group' => 'contact'],
            ['key' => 'contact_address', 'value' => '', 'group' => 'contact'],

            // Footer. A theme may add lists of links of its own, as settings
            // named `footer_<something>_links`; the dashboard shows whichever
            // a site's settings hold.
            ['key' => 'footer_intro', 'value' => '', 'group' => 'footer'],
            ['key' => 'footer_support_email', 'value' => '', 'group' => 'footer'],

            // Legal pages are normal CMS pages; these settings expose them in
            // the shared footer only after an editor provides their paths.
            ['key' => 'privacy_url', 'value' => '', 'group' => 'legal'],
            ['key' => 'terms_url', 'value' => '', 'group' => 'legal'],
            ['key' => 'cookie_url', 'value' => '', 'group' => 'legal'],
        ];

        foreach ($settings as $setting) {
            Setting::updateOrCreate(['key' => $setting['key']], $setting);
        }
    }
}
