<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Gives API keys and webhooks the site they belong to, as 2026_12_12_000004
 * did for content. Existing keys and webhooks join the install's first site.
 * A key's hash stays unique everywhere: the key alone names its site.
 */
return new class extends Migration
{
    private const TABLES = ['api_keys', 'webhooks'];

    public function up(): void
    {
        $site = DB::table('sites')->orderBy('id')->value('id');

        foreach (self::TABLES as $name) {
            // Added empty, filled in, made required, and only then given its
            // foreign key: MySQL won't change a column a foreign key uses.
            // Each step checks first, so a run that stopped part way can run again.
            if (! Schema::hasColumn($name, 'site_id')) {
                Schema::table($name, function (Blueprint $table) {
                    $table->unsignedBigInteger('site_id')->nullable()->after('id');
                });
            }

            DB::table($name)->whereNull('site_id')->update(['site_id' => $site]);

            if (collect(Schema::getColumns($name))->firstWhere('name', 'site_id')['nullable']) {
                Schema::table($name, function (Blueprint $table) {
                    $table->unsignedBigInteger('site_id')->nullable(false)->change();
                });
            }

            if (! collect(Schema::getForeignKeys($name))->contains(fn (array $key) => $key['columns'] === ['site_id'])) {
                Schema::table($name, function (Blueprint $table) {
                    $table->foreign('site_id')->references('id')->on('sites');
                });
            }
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropConstrainedForeignId('site_id');
            });
        }
    }
};
