<?php

namespace App\Http\Resources;

use App\Models\User;
use App\Support\Access;
use App\Support\Waitlist;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    /** Set on the account that is signing in, which also learns what its dashboard shows. */
    private bool $own = false;

    /** The signed-in person's own account, as their dashboard reads it. */
    public static function own(User $user): self
    {
        $resource = new self($user);
        $resource->own = true;

        return $resource;
    }

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => Access::roleOf($this->resource),
            // The overall admin: its role cannot be changed, nor it removed.
            'is_owner' => Access::isOwner($this->resource),
            // Only the control panel's overall admin manages the deployments.
            'manages_deployments' => Access::isOwner($this->resource) && (bool) config('tuxcms.fleet.panel'),
            // Whether this site keeps a waitlist, so the dashboard lists it.
            'has_waitlist' => $this->when($this->own, fn () => Waitlist::shown()),
            // The site built elsewhere that drafts can be previewed on, if any.
            'preview_site' => $this->when($this->own, fn () => \App\Models\Setting::getString('preview_site_url') ?: null),
            'permissions' => Access::isOwner($this->resource) ? array_keys(Access::PERMISSIONS) : Access::permissionsOf($this->resource),
            'email_verified_at' => $this->email_verified_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
