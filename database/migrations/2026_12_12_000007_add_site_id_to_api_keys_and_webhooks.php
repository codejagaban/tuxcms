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
            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable()->after('id');
            });

            DB::table($name)->update(['site_id' => $site]);

            Schema::table($name, function (Blueprint $table) {
                $table->unsignedBigInteger('site_id')->nullable(false)->change();
            });

            Schema::table($name, function (Blueprint $table) {
                $table->foreign('site_id')->references('id')->on('sites');
            });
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
