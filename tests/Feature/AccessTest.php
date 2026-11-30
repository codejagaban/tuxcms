<?php

namespace Tests\Feature;

use App\Models\Page;
use App\Models\User;
use App\Support\Access;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AccessTest extends TestCase
{
    use RefreshDatabase;

    private function as(string $role): User
    {
        $user = User::factory()->role($role)->create();
        Sanctum::actingAs($user);

        return $user;
    }

    private function page(): Page
    {
        return Page::create(['title' => 'Prices', 'slug' => 'prices', 'status' => 'draft', 'template' => 'default']);
    }

    public function test_a_viewer_can_look_but_not_change_anything(): void
    {
        $this->as('viewer');
        $page = $this->page();

        $this->getJson('/api/v1/media')->assertOk();
        $this->getJson('/api/v1/jobs')->assertOk();
        $this->putJson("/api/v1/pages/{$page->id}", ['title' => 'Changed'])->assertForbidden();
        $this->postJson('/api/v1/site/publish')->assertForbidden();
        $this->getJson('/api/v1/enquiries')->assertForbidden();
        $this->putJson('/api/v1/settings', ['settings' => []])->assertForbidden();
    }

    public function test_an_author_writes_but_cannot_publish_or_read_the_inbox(): void
    {
        $this->as('author');
        $page = $this->page();

        $this->putJson("/api/v1/pages/{$page->id}", ['title' => 'Changed'])->assertOk();
        $this->postJson('/api/v1/site/publish')->assertForbidden();
        $this->getJson('/api/v1/enquiries')->assertForbidden();
        $this->getJson('/api/v1/job-applications')->assertForbidden();
        $this->postJson('/api/v1/jobs', [])->assertForbidden();
    }

    public function test_only_a_publisher_decides_what_is_live(): void
    {
        $this->as('author');
        $this->postJson('/api/v1/pages', ['title' => 'Draft', 'slug' => 'draft-one', 'status' => 'draft'])->assertCreated();
        $this->postJson('/api/v1/pages', ['title' => 'Live', 'slug' => 'live-one', 'status' => 'published'])->assertJsonValidationErrors('status');

        $live = Page::create(['title' => 'Live', 'slug' => 'live-two', 'status' => 'published', 'template' => 'default']);
        $this->putJson("/api/v1/pages/{$live->id}", ['title' => 'Still live', 'status' => 'published'])->assertOk();
        $this->putJson("/api/v1/pages/{$live->id}", ['status' => 'draft'])->assertJsonValidationErrors('status');

        $this->as('editor');
        $this->putJson("/api/v1/pages/{$live->id}", ['status' => 'draft'])->assertOk();
    }

    public function test_an_editor_runs_the_site_but_not_its_settings_or_people(): void
    {
        $this->as('editor');

        $this->getJson('/api/v1/enquiries')->assertOk();
        $this->postJson('/api/v1/jobs', [])->assertUnprocessable();
        $this->putJson('/api/v1/settings', ['settings' => []])->assertForbidden();
        $this->getJson('/api/v1/users')->assertForbidden();
    }

    public function test_an_admin_adds_a_person_with_a_role(): void
    {
        $this->as('admin');

        $this->postJson('/api/v1/users', [
            'name' => 'Ada Okafor', 'email' => 'ada@example.com', 'password' => 'a-long-password', 'role' => 'author',
        ])->assertCreated()->assertJsonPath('data.role', 'author')->assertJsonPath('data.permissions', Access::ROLES['author']);

        $this->getJson('/api/v1/users')->assertOk()->assertJsonCount(2, 'data')->assertJsonCount(4, 'roles');
        $this->postJson('/api/v1/users', ['name' => 'X', 'email' => 'x@example.com', 'password' => 'a-long-password', 'role' => 'owner'])
            ->assertJsonValidationErrors('role');
    }

    public function test_me_carries_the_role_and_its_permissions(): void
    {
        $this->as('editor');

        $this->getJson('/api/v1/auth/me')->assertOk()
            ->assertJsonPath('data.role', 'editor')
            ->assertJsonPath('data.is_owner', false)
            ->assertJsonPath('data.permissions', Access::ROLES['editor']);
    }

    public function test_the_overall_admin_cannot_be_demoted_or_removed(): void
    {
        config(['tuxcms.owner_email' => 'owner@example.com']);
        $owner = User::factory()->role('admin')->create(['email' => 'Owner@Example.com']);
        $this->as('admin');

        $this->putJson("/api/v1/users/{$owner->id}", ['role' => 'editor'])->assertJsonValidationErrors('role');
        $this->deleteJson("/api/v1/users/{$owner->id}")->assertJsonValidationErrors('user');
        $this->assertSame('admin', Access::roleOf($owner->fresh()));
    }

    public function test_the_site_people_do_not_see_the_overall_admin_or_its_email(): void
    {
        config(['tuxcms.owner_email' => 'owner@example.com']);
        $owner = User::factory()->role('admin')->create(['email' => 'Owner@Example.com']);
        $admin = $this->as('admin');

        $listed = $this->getJson('/api/v1/users')->assertOk()->json('data');
        $this->assertSame([$admin->id], array_column($listed, 'id'));
        $this->assertStringNotContainsStringIgnoringCase('owner@example.com', json_encode($listed));

        // The overall admin still sees everyone, themself included.
        Sanctum::actingAs($owner);
        $this->assertEqualsCanonicalizing([$owner->id, $admin->id], array_column($this->getJson('/api/v1/users')->json('data'), 'id'));
    }

    public function test_the_overall_admin_passes_every_check_whatever_its_role(): void
    {
        config(['tuxcms.owner_email' => 'owner@example.com']);
        $owner = User::factory()->role('viewer')->create(['email' => 'owner@example.com']);
        Sanctum::actingAs($owner);

        $this->getJson('/api/v1/users')->assertOk();
        $this->getJson('/api/v1/auth/me')->assertJsonPath('data.role', 'admin')->assertJsonPath('data.is_owner', true);
    }

    public function test_nobody_changes_their_own_role_or_removes_the_last_admin(): void
    {
        $admin = $this->as('admin');

        $this->putJson("/api/v1/users/{$admin->id}", ['role' => 'viewer'])->assertJsonValidationErrors('role');
        $this->deleteJson("/api/v1/users/{$admin->id}")->assertJsonValidationErrors('user');

        $editor = User::factory()->role('editor')->create();
        $this->putJson("/api/v1/users/{$editor->id}", ['role' => 'admin'])->assertOk()->assertJsonPath('data.role', 'admin');
        $this->deleteJson("/api/v1/users/{$editor->id}")->assertOk();
        $this->assertModelMissing($editor);
    }

    public function test_sync_moves_old_subscribers_to_viewer_and_makes_the_owner_admin(): void
    {
        config(['tuxcms.owner_email' => 'owner@example.com']);
        \Spatie\Permission\Models\Role::findOrCreate('subscriber', 'web');
        $reader = User::factory()->role('subscriber')->create();
        $owner = User::factory()->role('viewer')->create(['email' => 'owner@example.com']);

        Access::sync();

        $this->assertSame('viewer', Access::roleOf($reader->fresh()));
        $this->assertTrue($owner->fresh()->hasRole('admin'));
        $this->assertDatabaseMissing('roles', ['name' => 'subscriber']);
    }

    public function test_user_create_gives_the_first_account_admin_and_later_ones_the_role_asked(): void
    {
        User::query()->delete();

        $this->artisan('user:create', ['--name' => 'First', '--email' => 'first@example.com', '--role' => 'viewer'])
            ->expectsQuestion('Password (min 8 characters)', 'a-long-password')->assertSuccessful();
        $this->artisan('user:create', ['--name' => 'Second', '--email' => 'second@example.com', '--role' => 'author'])
            ->expectsQuestion('Password (min 8 characters)', 'a-long-password')->assertSuccessful();

        $this->assertSame('admin', Access::roleOf(User::where('email', 'first@example.com')->first()));
        $this->assertSame('author', Access::roleOf(User::where('email', 'second@example.com')->first()));
    }

    public function test_an_admin_sets_a_new_password_and_the_person_is_signed_out(): void
    {
        $this->as('admin');
        $editor = User::factory()->role('editor')->create(['email' => 'ed@example.com']);
        $editor->createToken('auth_token');

        $this->putJson("/api/v1/users/{$editor->id}", ['password' => 'short'])->assertJsonValidationErrors('password');
        $this->putJson("/api/v1/users/{$editor->id}", ['password' => 'a-new-long-password'])->assertOk();

        $this->assertSame(0, $editor->tokens()->count());
        $this->postJson('/api/v1/auth/login', ['email' => 'ed@example.com', 'password' => 'a-new-long-password'])->assertOk();
    }

    public function test_only_the_overall_admin_sets_their_own_password(): void
    {
        config(['tuxcms.owner_email' => 'owner@example.com']);
        $owner = User::factory()->role('admin')->create(['email' => 'owner@example.com']);

        $this->as('admin');
        $this->putJson("/api/v1/users/{$owner->id}", ['password' => 'a-new-long-password'])->assertJsonValidationErrors('password');

        Sanctum::actingAs($owner);
        $this->putJson("/api/v1/users/{$owner->id}", ['password' => 'a-new-long-password'])->assertOk();
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('a-new-long-password', $owner->fresh()->password));
    }

    public function test_someone_who_cannot_manage_users_cannot_set_a_password(): void
    {
        $admin = User::factory()->role('admin')->create();
        $this->as('editor');

        $this->putJson("/api/v1/users/{$admin->id}", ['password' => 'a-new-long-password'])->assertForbidden();
    }
}
