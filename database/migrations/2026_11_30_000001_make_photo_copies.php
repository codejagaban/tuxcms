<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

/**
 * Photos uploaded before uploads made smaller WebP copies get them now, so
 * the next build can serve them. A photo that cannot be copied keeps its
 * original; the command reports it and carries on.
 */
return new class extends Migration
{
    public function up(): void
    {
        // A new install has no photos yet, and uploads are only kept to a
        // site by a later migration, so there is nothing to do.
        if (! DB::table('media')->exists()) {
            return;
        }

        Artisan::call('media-library:regenerate', ['--only-missing' => true, '--force' => true]);
    }

    public function down(): void
    {
        // The copies are harmless to keep.
    }
};
