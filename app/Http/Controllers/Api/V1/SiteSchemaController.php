<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Site;
use App\Support\CurrentSite;
use App\Support\InvalidThemeManifest;
use App\Support\SiteSchema;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * The site's own section types and enquiry kinds: what a site built
 * elsewhere declares so its editors can fill the sections its pages draw.
 */
class SiteSchemaController extends Controller
{
    public function show(): JsonResponse
    {
        return response()->json(['data' => SiteSchema::raw($this->site())]);
    }

    /** Replace the schema. It is checked whole, and nothing is saved when any of it is wrong. */
    public function update(Request $request): JsonResponse
    {
        $schema = $request->validate([
            'sections' => ['nullable', 'array'],
            'enquiries' => ['nullable', 'array'],
        ]);
        $site = $this->site();

        try {
            SiteSchema::save($site, array_filter($schema, fn ($part) => $part !== null));
        } catch (InvalidThemeManifest $error) {
            throw ValidationException::withMessages(['schema' => $error->getMessage()]);
        }

        return response()->json(['data' => SiteSchema::raw($site->fresh())]);
    }

    private function site(): Site
    {
        return Site::findOrFail(app(CurrentSite::class)->id());
    }
}
