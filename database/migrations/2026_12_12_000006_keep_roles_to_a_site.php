<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A person's role belongs to a site (spatie/laravel-permission's teams, with
 * the site as the team). Roles given so far are given on the install's first
 * site. Roles themselves stay shared by every site. Each person also
 * remembers the site they last worked on.
 *
 * A new install already made these columns when it created the tables.
 */
return new class extends Migration
{
    private const PIVOTS = [
        'model_has_roles' => ['role_id', 'model_has_roles_role_model_type_primary'],
        'model_has_permissions' => ['permission_id', 'model_has_permissions_permission_model_type_primary'],
    ];

    public function up(): void
    {
        $site = DB::table('sites')->orderBy('id')->value('id');

        if (! Schema::hasColumn('roles', 'site_id')) {
            Schema::table('roles', function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable()->after('id');
                $table->index('site_id', 'roles_team_foreign_key_index');
            });
        }

        foreach (self::PIVOTS as $name => [$key, $primary]) {
            if (Schema::hasColumn($name, 'site_id')) {
                continue;
            }

            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable()->first();
            });

            DB::table($name)->update(['site_id' => $site]);

            Schema::table($name, function (Blueprint $table) use ($key, $primary) {
                $table->unsignedBigInteger('site_id')->nullable(false)->change();
                $table->dropPrimary($primary);
                $table->primary(['site_id', $key, 'model_id', 'model_type'], $primary);
                $table->index('site_id', $table->getTable().'_team_foreign_key_index');
            });
        }

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('current_site_id')->nullable()->after('id')->constrained('sites')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('current_site_id');
        });

        // The site columns stay: without the teams setting they are not read.
    }
};
