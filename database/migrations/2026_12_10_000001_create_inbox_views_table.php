<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * When each person last opened each inbox screen, so the sidebar can count
 * what arrived since. People who already have an account start from now,
 * so the first count is not every message the site has ever received.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inbox_views', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('box', 32);
            $table->timestamp('seen_at');
            $table->unique(['user_id', 'box']);
        });

        $now = now();
        $rows = [];
        foreach (DB::table('users')->pluck('id') as $id) {
            foreach (['enquiries', 'applications', 'waitlist'] as $box) {
                $rows[] = ['user_id' => $id, 'box' => $box, 'seen_at' => $now];
            }
        }
        foreach (array_chunk($rows, 300) as $chunk) {
            DB::table('inbox_views')->insert($chunk);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('inbox_views');
    }
};
