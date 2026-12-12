<?php

namespace Tests\Feature;

use App\Models\Post;
use App\Models\Site;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

/** A person's role belongs to a site, and in the cloud they only reach their own sites. */
class SitePeopleTest extends TestCase
{
    private Site $first;

    private Site $other;

    protected function setUp(): void
    {
        parent::setUp();

        $this->first = Site::query()->orderBy('id')->firstOrFail();
        $this->other = Site::create(['name' => 'Other']);
    }

    public function test_a_role_on_one_site_gives_nothing_on_another(): void
    {
        $user = User::factory()->create()->assignRole('admin');

        $this->assertSame('admin', Access::roleOf($user));
        $this->assertTrue($user->can('manage users'));

        $this->onSite($this->other);
        $user->unsetRelation('roles')->unsetRelation('permissions');

        $this->assertSame('viewer', Access::roleOf($user));
        $this->assertFalse($user->can('manage users'));
        $this->assertSame([$this->first->id], $user->siteIds()->all());
    }

    public function test_in_the_cloud_people_work_on_their_own_site(): void
    {
        config(['tuxcms.cloud' => true]);
        $this->onSite($this->other, fn () => Post::create(['title' => 'Theirs', 'status' => 'draft']));
        $this->onSite($this->first, fn () => Post::create(['title' => 'Mine', 'status' => 'draft']));
        $user = $this->member($this->other, 'author');
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($user);
        $this->getJson('/api/v1/posts')->assertOk()->assertJsonPath('meta.total', 1)->assertJsonPath('data.0.title', 'Theirs');
    }

    public function test_in_the_cloud_the_last_site_chosen_is_used_only_if_they_belong_to_it(): void
    {
        config(['tuxcms.cloud' => true]);
        $this->onSite($this->other, fn () => Post::create(['title' => 'Theirs', 'status' => 'draft']));
        $user = $this->member($this->first, 'admin');
        $user->forceFill(['current_site_id' => $this->other->id])->save();
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($user);
        $this->getJson('/api/v1/posts')->assertOk()->assertJsonPath('meta.total', 0);

        $this->member($this->other, 'viewer', $user);
        app(CurrentSite::class)->forget();
        $this->getJson('/api/v1/posts')->assertOk()->assertJsonPath('meta.total', 1);
    }

    public function test_in_the_cloud_the_role_is_the_one_held_on_the_chosen_site(): void
    {
        config(['tuxcms.cloud' => true]);
        $user = $this->member($this->first, 'admin');
        $this->member($this->other, 'author', $user);
        $user->forceFill(['current_site_id' => $this->other->id])->save();
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($user);
        $this->getJson('/api/v1/users')->assertForbidden();
    }

    public function test_in_the_cloud_an_account_on_no_site_is_turned_away(): void
    {
        $user = User::factory()->create();
        $user->syncRoles([]);
        config(['tuxcms.cloud' => true]);

        Sanctum::actingAs($user);
        $this->getJson('/api/v1/posts')->assertForbidden();
    }

    public function test_in_the_cloud_the_people_screen_shows_and_changes_only_this_sites_people(): void
    {
        config(['tuxcms.cloud' => true]);
        $admin = $this->member($this->first, 'admin');
        $stranger = $this->member($this->other, 'admin');
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($admin);
        $this->getJson('/api/v1/users')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $admin->id);
        $this->putJson('/api/v1/users/'.$stranger->id, ['role' => 'viewer'])->assertNotFound();
        $this->deleteJson('/api/v1/users/'.$stranger->id)->assertNotFound();
        $this->assertNotNull($stranger->fresh());
    }

    public function test_removing_someone_keeps_their_account_while_they_belong_to_another_site(): void
    {
        config(['tuxcms.cloud' => true]);
        $admin = $this->member($this->first, 'admin');
        $both = $this->member($this->first, 'editor');
        $this->member($this->other, 'editor', $both);
        $onlyHere = $this->member($this->first, 'author');
        app(CurrentSite::class)->forget();

        Sanctum::actingAs($admin);
        $this->deleteJson('/api/v1/users/'.$both->id)->assertOk();
        $this->deleteJson('/api/v1/users/'.$onlyHere->id)->assertOk();

        $this->assertSame([$this->other->id], $both->fresh()->siteIds()->all());
        $this->assertNull($onlyHere->fresh());
    }

    public function test_an_install_from_before_gives_its_roles_on_the_first_site(): void
    {
        $user = User::factory()->role('editor')->create();
        $users = User::factory()->count(2)->create()->each(fn (User $user) => $user->syncRoles([]));

        // The tables as an install from before had them.
        Schema::table('users', fn (Blueprint $table) => $table->dropConstrainedForeignId('current_site_id'));
        Schema::table('model_has_roles', function (Blueprint $table) {
            $table->dropPrimary('model_has_roles_role_model_type_primary');
            $table->dropIndex('model_has_roles_team_foreign_key_index');
        });
        Schema::table('model_has_roles', function (Blueprint $table) {
            $table->dropColumn('site_id');
            $table->primary(['role_id', 'model_id', 'model_type'], 'model_has_roles_role_model_type_primary');
        });
        DB::table('model_has_roles')->insert(['role_id' => Role::findByName('author')->id, 'model_id' => $users[0]->id, 'model_type' => $users[0]->getMorphClass()]);

        (require database_path('migrations/2026_12_12_000006_keep_roles_to_a_site.php'))->up();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $this->assertSame([$this->first->id], $user->siteIds()->all());
        $this->assertSame('editor', Access::roleOf($user->fresh()));
        $this->assertSame('author', Access::roleOf($users[0]->fresh()));
        $this->assertTrue(Schema::hasColumn('users', 'current_site_id'));
    }

    private function member(Site $site, string $role, ?User $user = null): User
    {
        return $this->onSite($site, fn () => $user ? $user->assignRole($role) : User::factory()->role($role)->create());
    }

    private function onSite(Site $site, ?callable $then = null): mixed
    {
        app(CurrentSite::class)->set($site);

        return $then ? $then() : null;
    }
}
