<?php

namespace App\Support;

use App\Models\User;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Who may do what in the dashboard. The one list of permissions and roles:
 * the routes check these permissions, the dashboard hides what a role cannot
 * use, and the migration and seeders write them to the database from here.
 *
 * The overall admin is the account whose email is config('tuxcms.owner_email').
 * It always holds the admin role, passes every check, and no other account can
 * change its role or remove it.
 */
class Access
{
    /** What each permission lets a person do, as the dashboard describes it. */
    public const PERMISSIONS = [
        'edit pages' => 'Create, edit and delete pages, with their sections and search settings',
        'edit blog' => 'Write, edit and delete blog posts and their tags',
        'manage jobs' => 'Post, edit and close vacancies',
        'read inbox' => 'Read enquiries, job applications and the waitlist, open CVs, export the waitlist and release or delete held messages',
        'manage media' => 'Upload and delete photographs and files',
        'publish site' => 'Publish the site, so changes go live',
        'manage settings' => 'Change the site settings',
        'manage users' => 'Add people, change their roles and remove them',
    ];

    /** Each role and its permissions, from the most to the least. */
    public const ROLES = [
        'admin' => ['edit pages', 'edit blog', 'manage jobs', 'read inbox', 'manage media', 'publish site', 'manage settings', 'manage users'],
        'editor' => ['edit pages', 'edit blog', 'manage jobs', 'read inbox', 'manage media', 'publish site'],
        'author' => ['edit pages', 'edit blog', 'manage media'],
        'viewer' => [],
    ];

    /** One line on each role, for the dashboard. */
    public const DESCRIPTIONS = [
        'admin' => 'Everything, including settings and the people who sign in.',
        'editor' => 'Writes, edits and publishes, reads the inbox, and runs the vacancies.',
        'author' => 'Writes and edits pages and posts for an editor to publish.',
        'viewer' => 'Signs in to look around, and changes nothing.',
    ];

    /** The role a new account gets when none is chosen. */
    public const DEFAULT_ROLE = 'editor';

    /** @return array<int, string> */
    public static function roles(): array
    {
        return array_keys(self::ROLES);
    }

    public static function ownerEmail(): ?string
    {
        $email = config('tuxcms.owner_email');

        return filled($email) ? strtolower(trim($email)) : null;
    }

    public static function isOwner(?User $user): bool
    {
        return $user !== null && self::ownerEmail() !== null && strtolower($user->email) === self::ownerEmail();
    }

    /** The role an account holds; an account with none is treated as a viewer. */
    public static function roleOf(User $user): string
    {
        if (self::isOwner($user)) {
            return 'admin';
        }

        $held = $user->getRoleNames();
        foreach (self::roles() as $role) {
            if ($held->contains($role)) {
                return $role;
            }
        }

        return 'viewer';
    }

    /** @return array<int, string> */
    public static function permissionsOf(User $user): array
    {
        return self::ROLES[self::roleOf($user)];
    }

    /**
     * Writes the permissions and roles to the database, removes any left from
     * before, moves old subscribers to viewer, and makes sure the overall
     * admin holds the admin role. Safe to run again.
     */
    public static function sync(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (array_keys(self::PERMISSIONS) as $name) {
            Permission::findOrCreate($name, 'web');
        }
        Permission::where('guard_name', 'web')->whereNotIn('name', array_keys(self::PERMISSIONS))->delete();

        foreach (self::ROLES as $name => $permissions) {
            Role::findOrCreate($name, 'web')->syncPermissions($permissions);
        }

        if ($subscriber = Role::where('name', 'subscriber')->where('guard_name', 'web')->first()) {
            foreach (User::role('subscriber')->get() as $user) {
                $user->syncRoles(['viewer']);
            }
            $subscriber->delete();
        }

        if (($email = self::ownerEmail()) && ($owner = User::whereRaw('lower(email) = ?', [$email])->first())) {
            $owner->syncRoles(['admin']);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
