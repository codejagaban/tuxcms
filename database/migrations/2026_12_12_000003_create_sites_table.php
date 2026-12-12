<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A site is everything one customer edits: its pages, posts, jobs and inbox.
 * A self-hosted install has exactly one, made here from its existing name;
 * TuxCMS Cloud has one per customer. See App\Support\CurrentSite.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sites', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->timestamps();
        });

        $stored = Schema::hasTable('settings')
            ? DB::table('settings')->where('key', 'site_name')->value('value')
            : null;
        $name = is_string($stored) ? json_decode($stored, true) : null;

        DB::table('sites')->insert([
            'name' => is_string($name) && filled($name) ? $name : (string) config('app.name', 'Website'),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('sites');
    }
};
