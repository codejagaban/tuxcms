<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

/**
 * Photos uploaded before uploads made smaller WebP copies get them now, so
 * the next build can serve them. A photo that cannot be copied keeps its
 * original; the command reports it and carries on.
 */
return new class extends Migration
{
    public function up(): void
    {
        Artisan::call('media-library:regenerate', ['--only-missing' => true, '--force' => true]);
    }

    public function down(): void
    {
        // The copies are harmless to keep.
    }
};
