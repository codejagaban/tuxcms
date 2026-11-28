<?php

namespace App\Http\Resources;

use App\Support\Access;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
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
            'permissions' => Access::isOwner($this->resource) ? array_keys(Access::PERMISSIONS) : Access::permissionsOf($this->resource),
            'email_verified_at' => $this->email_verified_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
