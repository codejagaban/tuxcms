<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Which enquiries and applications each person has opened, so the ones they
 * have not stand out. Everything that arrived before their inbox_views
 * seen_at counts as read already, so this only holds newer messages.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inbox_reads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('box', 32);
            $table->unsignedBigInteger('item_id');
            $table->timestamp('read_at');
            $table->unique(['user_id', 'box', 'item_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inbox_reads');
    }
};
