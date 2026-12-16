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
 *
 * Every step checks before it acts, so the migration can run again on a
 * database it stopped part way through: MySQL can't roll back a schema change.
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
            });
        }

        if (! Schema::hasIndex('roles', 'roles_team_foreign_key_index')) {
            Schema::table('roles', function (Blueprint $table) {
                $table->index('site_id', 'roles_team_foreign_key_index');
            });
        }

        foreach (self::PIVOTS as $name => [$key, $primary]) {
            $this->keepToASite($name, $key, $primary, $site);
        }

        if (! Schema::hasColumn('users', 'current_site_id')) {
            Schema::table('users', function (Blueprint $table) {
                $table->unsignedBigInteger('current_site_id')->nullable()->after('id');
            });
        }

        if (! $this->hasForeignKey('users', 'current_site_id')) {
            Schema::table('users', function (Blueprint $table) {
                $table->foreign('current_site_id')->references('id')->on('sites')->nullOnDelete();
            });
        }
    }

    private function keepToASite(string $name, string $key, string $primary, ?int $site): void
    {
        if (! Schema::hasColumn($name, 'site_id')) {
            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable()->first();
            });
        }

        DB::table($name)->whereNull('site_id')->update(['site_id' => $site]);

        $column = collect(Schema::getColumns($name))->firstWhere('name', 'site_id');

        if ($column['nullable']) {
            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable(false)->change();
            });
        }

        $indexes = collect(Schema::getIndexes($name));
        $current = $indexes->firstWhere('primary', true);

        if (($current['columns'][0] ?? null) !== 'site_id') {
            // The role's foreign key leans on the old primary key, whose first
            // column is the role. MySQL won't drop that key until the foreign
            // key has another index that starts with the role.
            $covered = $indexes->contains(fn (array $index) => ! $index['primary'] && $index['columns'][0] === $key);

            if (! $covered) {
                Schema::table($name, function (Blueprint $table) use ($name, $key) {
                    $table->index($key, "{$name}_{$key}_index");
                });
            }

            Schema::table($name, function (Blueprint $table) use ($key, $primary) {
                $table->dropPrimary($primary);
                $table->primary(['site_id', $key, 'model_id', 'model_type'], $primary);
            });
        }

        if (! Schema::hasIndex($name, "{$name}_team_foreign_key_index")) {
            Schema::table($name, function (Blueprint $table) use ($name) {
                $table->index('site_id', "{$name}_team_foreign_key_index");
            });
        }
    }

    private function hasForeignKey(string $table, string $column): bool
    {
        return collect(Schema::getForeignKeys($table))->contains(fn (array $key) => $key['columns'] === [$column]);
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('current_site_id');
        });

        // The site columns stay: without the teams setting they are not read.
    }
};
