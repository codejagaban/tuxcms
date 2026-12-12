<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Gives settings, the mailbox, tags and uploads the site they belong to, as
 * 2026_12_12_000004 did for content. Existing rows join the install's first
 * site. A setting's key becomes unique within a site.
 */
return new class extends Migration
{
    private const TABLES = ['settings', 'mail_settings', 'tags', 'media', 'media_libraries'];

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

        Schema::table('settings', function (Blueprint $table) {
            $table->unique(['site_id', 'key']);
            $table->dropUnique(['key']);
        });
    }

    public function down(): void
    {
        Schema::table('settings', function (Blueprint $table) {
            $table->unique(['key']);
            $table->dropUnique(['site_id', 'key']);
        });

        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropConstrainedForeignId('site_id');
            });
        }
    }
};
