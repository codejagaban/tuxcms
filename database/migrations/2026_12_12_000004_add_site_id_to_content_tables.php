<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Gives every piece of content the site it belongs to. Existing content is
 * moved onto the install's first site, so a self-hosted install works exactly
 * as before. Slugs, author names and waitlist emails become unique within a site rather than
 * across the whole database.
 */
return new class extends Migration
{
    /** The tables whose rows belong to a site. */
    private const TABLES = [
        'pages', 'page_sections', 'page_revisions', 'seos',
        'posts', 'post_revisions', 'authors',
        'job_posts', 'job_applications',
        'enquiries', 'waitlist_signups',
    ];

    /** Columns that were unique in the whole database and become unique within a site. */
    private const UNIQUE = ['posts' => 'slug', 'job_posts' => 'slug', 'authors' => 'name', 'waitlist_signups' => 'email'];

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

        // parent_id keeps its own index for its foreign key, so the old key can go.
        Schema::table('pages', function (Blueprint $table) {
            $table->unique(['site_id', 'parent_id', 'slug']);
            $table->dropUnique(['parent_id', 'slug']);
        });

        foreach (self::UNIQUE as $name => $column) {
            Schema::table($name, function (Blueprint $table) use ($column) {
                $table->unique(['site_id', $column]);
                $table->dropUnique([$column]);
            });
        }
    }

    public function down(): void
    {
        foreach (self::UNIQUE as $name => $column) {
            Schema::table($name, function (Blueprint $table) use ($column) {
                $table->unique([$column]);
                $table->dropUnique(['site_id', $column]);
            });
        }

        Schema::table('pages', function (Blueprint $table) {
            $table->unique(['parent_id', 'slug']);
            $table->dropUnique(['site_id', 'parent_id', 'slug']);
        });

        foreach (self::TABLES as $name) {
            Schema::table($name, function (Blueprint $table) {
                $table->dropConstrainedForeignId('site_id');
            });
        }
    }
};
