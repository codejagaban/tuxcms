<?php

use App\Models\User;
use App\Support\Access;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Roles and permissions used to be seeded but never given out or checked, so
 * every account could do everything. Now the routes check them, so every
 * existing account needs a role before that starts.
 *
 * The overall admin (config tuxcms.owner_email) becomes the admin. When it
 * already exists here, everyone else becomes an editor: they keep editing and
 * publishing, and the overall admin decides who else runs the site. When it
 * does not exist yet, everyone becomes an admin, so no install is left with
 * nobody able to manage it.
 */
return new class extends Migration
{
    public function up(): void
    {
        // Roles are kept to a site by a later migration. Until it runs, an
        // install that set up its tables before then has no site column.
        $registrar = app(PermissionRegistrar::class);
        $teams = $registrar->teams;
        $registrar->teams = $teams && Schema::hasColumn('model_has_roles', 'site_id');

        try {
            $this->giveEveryoneARole();
        } finally {
            $registrar->teams = $teams;
        }
    }

    private function giveEveryoneARole(): void
    {
        Access::sync();

        $owner = User::all()->first(fn (User $user) => Access::isOwner($user));
        $role = $owner ? Access::DEFAULT_ROLE : 'admin';

        foreach (User::doesntHave('roles')->get() as $user) {
            $user->assignRole(Access::isOwner($user) ? 'admin' : $role);
        }
    }

    public function down(): void
    {
        // Roles stay; without the checks they are harmless.
    }
};
