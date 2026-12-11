<?php

namespace App\Http\Resources\Headless;

use App\Models\JobPost;
use App\Support\Site;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An open vacancy as the public API shows it. Applications go through
 * POST /api/v1/job-applications with the job's slug, so the address
 * applications are emailed to stays private.
 *
 * @mixin JobPost
 */
class JobResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $path = '/careers/'.$this->slug.'/';

        return [
            'slug' => $this->slug,
            'title' => $this->title,
            'location' => $this->location,
            'job_type' => $this->job_type,
            'hours' => $this->hours,
            'salary' => $this->salary,
            'employment_type' => $this->employment_type,
            'summary' => $this->summary,
            'description' => $this->when($request->routeIs('headless.jobs.show'), fn () => $this->description),
            'responsibilities' => $this->when($request->routeIs('headless.jobs.show'), fn () => $this->responsibilities ?? []),
            'essential' => $this->when($request->routeIs('headless.jobs.show'), fn () => $this->essential ?? []),
            'desirable' => $this->when($request->routeIs('headless.jobs.show'), fn () => $this->desirable ?? []),
            'benefits' => $this->when($request->routeIs('headless.jobs.show'), fn () => $this->benefits ?? []),
            'path' => $path,
            'url' => Site::url().$path,
            'published_at' => $this->published_at?->toIso8601String(),
            'closes_at' => $this->closes_at?->toDateString(),
        ];
    }
}
