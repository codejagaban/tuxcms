<?php

namespace App\Http\Resources;

use App\Models\Site;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use App\Support\Features;
use App\Support\PreviewSites;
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
        $site = $this->own ? self::currentSite() : null;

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
            'has_waitlist' => $this->when($this->own, fn () => $site !== null && Waitlist::shown()),
            // The blog and jobs, each shown only on a site that uses it.
            'features' => $this->when($this->own, fn () => $site !== null ? Features::all() : array_fill_keys(Features::ALL, false)),
            // The sites built elsewhere that drafts can be previewed on.
            'preview_sites' => $this->when($this->own, fn () => $site !== null ? PreviewSites::all() : []),
            // TuxCMS Cloud: the site being worked on, and every site the account can move to.
            'cloud' => $this->when($this->own, fn () => CurrentSite::cloud()),
            'site' => $this->when($this->own, fn () => $site ? ['id' => $site->id, 'name' => $site->name, 'suspended' => $site->isSuspended()] : null),
            'sites' => $this->when($this->own, fn () => CurrentSite::cloud() ? $this->sites() : []),
            'permissions' => Access::isOwner($this->resource) ? array_keys(Access::PERMISSIONS) : Access::permissionsOf($this->resource),
            'email_verified_at' => $this->email_verified_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** The site the request works on, or null when none is chosen. */
    private static function currentSite(): ?Site
    {
        $current = app(CurrentSite::class);

        if (CurrentSite::cloud() && ! $current->has()) {
            return null;
        }

        return Site::find($current->id());
    }

    /** @return array<int, array{id: int, name: string, role: string}> */
    private function sites(): array
    {
        $ids = Access::isOwner($this->resource) ? Site::query()->pluck('id') : $this->resource->siteIds();

        return Site::whereKey($ids)->orderBy('name')->get()
            ->map(fn (Site $site) => [
                'id' => $site->id,
                'name' => $site->name,
                'role' => app(CurrentSite::class)->run($site, fn () => Access::roleOf($this->resource->unsetRelation('roles'))),
            ])->all();
    }
}
