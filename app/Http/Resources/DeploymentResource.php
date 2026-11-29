<?php

namespace App\Http\Resources;

use App\Support\Fleet;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DeploymentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $status = $this->last_status;
        $release = $status['release'] ?? null;

        return [
            'id' => $this->id,
            'name' => $this->name,
            'url' => $this->url,
            'status' => $status,
            // Whether it runs the same build as this panel, by commit.
            'same_release' => $release ? strtok($release, ' ') === strtok(Fleet::release(), ' ') : null,
            // Whether a newer release than the site runs is published.
            'behind' => $release && ($latest = app(\App\Services\Fleet\Updater::class)->latest())
                ? strtok($release, ' ') !== $latest['commit'] : null,
            'error' => $this->last_error,
            'checked_at' => $this->last_checked_at?->toAtomString(),
            'created_at' => $this->created_at?->toAtomString(),
        ];
    }
}
