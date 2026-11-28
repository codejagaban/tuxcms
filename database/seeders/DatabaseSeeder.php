<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            RoleSeeder::class,
            SettingSeeder::class,
        ]);

        User::firstOrCreate(
            ['email' => 'admin@tuxcms.com'],
            [
                'name' => 'Site Admin',
                'password' => Hash::make('password'),
            ]
        )->syncRoles(['admin']);
    }
}
