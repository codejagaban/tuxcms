<?php

namespace App\Console\Commands;

use App\Models\Site;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * Creates an account with a role. This replaces public self-registration,
 * which has no place in a single-site CMS. The overall admin
 * (config tuxcms.owner_email) and the first account on an install are always
 * admins; anyone else is an editor unless --role says otherwise.
 */
class CreateUser extends Command
{
    protected $signature = 'user:create
                            {--name= : The user\'s display name}
                            {--email= : The user\'s email address}
                            {--role= : admin, editor, author or viewer}
                            {--site= : In TuxCMS Cloud, the id of the site they join}';

    protected $description = 'Create a CMS user account';

    public function handle(): int
    {
        $name = $this->option('name') ?: $this->ask('Name');
        $email = $this->option('email') ?: $this->ask('Email');
        $role = $this->option('role') ?: Access::DEFAULT_ROLE;
        if (! in_array($role, Access::roles(), true)) {
            $this->error('The role must be one of: '.implode(', ', Access::roles()).'.');

            return self::FAILURE;
        }
        $password = $this->secret('Password (min 8 characters)');

        $validator = Validator::make(
            compact('name', 'email', 'password'),
            [
                'name' => 'required|string|max:255',
                'email' => 'required|email|max:255|unique:users,email',
                'password' => ['required', Password::min(8)],
            ]
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        if (CurrentSite::cloud()) {
            $site = Site::find($this->option('site'));
            if (! $site) {
                $this->error('In TuxCMS Cloud, choose the site they join with --site=<id>.');

                return self::FAILURE;
            }
            app(CurrentSite::class)->set($site);
        }

        $first = User::doesntExist();
        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make($password),
        ]);

        $role = Access::isOwner($user) || $first ? 'admin' : $role;
        Access::sync();
        $user->syncRoles([$role]);

        $this->info("Created {$role} {$email}.");

        return self::SUCCESS;
    }
}
