<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * While 2026_12_12_000006 could not run on MySQL, the live sites were given
 * `site_id DEFAULT 1` so the code before sites could still save. Every model
 * now names its own site, and a default would quietly put a forgotten row on
 * the first site, so the defaults go. Nothing changes where there were none.
 */
return new class extends Migration
{
    private const TABLES = [
        'pages', 'page_sections', 'page_revisions', 'seos',
        'posts', 'post_revisions', 'authors',
        'job_posts', 'job_applications',
        'enquiries', 'waitlist_signups',
        'settings', 'tags', 'media', 'media_libraries', 'mail_settings',
        'model_has_roles',
    ];

    public function up(): void
    {
        if (! in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        foreach (self::TABLES as $name) {
            if (Schema::hasColumn($name, 'site_id')) {
                DB::statement("ALTER TABLE `{$name}` ALTER COLUMN `site_id` DROP DEFAULT");
            }
        }
    }

    public function down(): void
    {
        //
    }
};
