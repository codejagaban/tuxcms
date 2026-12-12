<?php

namespace App\Services\Media;

use App\Support\CurrentSite;
use Spatie\MediaLibrary\MediaCollections\Models\Media;
use Spatie\MediaLibrary\Support\PathGenerator\DefaultPathGenerator;

/**
 * Where an upload's files go. A self-hosted install keeps the usual
 * `<id>/file.jpg`; in TuxCMS Cloud each site's uploads sit in their own
 * folder, `sites/<site>/<id>/file.jpg`, so a site can be measured, moved or
 * removed as one.
 */
class SitePathGenerator extends DefaultPathGenerator
{
    protected function getBasePath(Media $media): string
    {
        $base = parent::getBasePath($media);

        return CurrentSite::cloud() ? 'sites/'.$media->getAttribute('site_id').'/'.$base : $base;
    }
}
