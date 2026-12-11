<?php

namespace App\Http\Controllers\Api\V1\Headless;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Services\Site\NavigationBuilder;
use App\Support\PublicImage;
use App\Support\Site;
use Illuminate\Http\JsonResponse;

/**
 * Everything a site built elsewhere needs on every page, in one call: the
 * site's name and logo, its menu, contact details, social and legal links.
 *
 * Only settings the site itself shows. Keys, analytics IDs, mail settings
 * and where forms are delivered never come through here, and the contact
 * email stays out whenever the site keeps it off its own pages.
 */
class SiteController extends Controller
{
    public function __invoke(NavigationBuilder $navigation): JsonResponse
    {
        $hidden = Site::emailHidden();

        return response()->json(['data' => [
            'name' => Site::name(),
            'tagline' => Site::tagline(),
            'description' => Site::description(),
            'url' => Site::url(),
            'locale' => Setting::getString('site_locale') ?: config('app.locale'),
            'logo' => PublicImage::from(Setting::getString('site_logo'), Site::name()),
            'share_image' => PublicImage::from(Setting::getString('default_og_image'), Setting::getString('default_og_image_alt')),
            'navigation' => $this->menu($navigation->build()),
            'contact' => [
                'email' => $hidden ? null : Setting::getString('contact_email'),
                'phone' => Setting::getString('contact_phone'),
                'address' => Setting::getString('contact_address'),
                'whatsapp_url' => Site::whatsappUrl(),
                'company_number' => Setting::getString('company_number'),
            ],
            'social' => Site::socialLinks(),
            'footer' => [
                'intro' => Setting::getString('footer_intro'),
                'support_email' => $hidden ? null : Setting::getString('footer_support_email'),
            ],
            'legal' => Site::legalLinks(),
            'noindex' => Site::isNoindex(),
        ]]);
    }

    /** The menu without "active", which only means something on a built page. */
    private function menu(array $items): array
    {
        return array_map(fn (array $item) => [
            'label' => $item['label'],
            'url' => $item['url'],
            'children' => $this->menu($item['children']),
        ], $items);
    }
}
