<?php

namespace Database\Seeders;

use App\Support\Access;
use Illuminate\Database\Seeder;

/** Writes the roles and permissions from App\Support\Access. */
class RoleSeeder extends Seeder
{
    public function run(): void
    {
        Access::sync();
    }
}
