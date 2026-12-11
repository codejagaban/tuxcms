<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The key a site built elsewhere (Next.js, Astro) reads content with, found
 * by its hash. It counts its requests and remembers the last site that
 * called it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_keys', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            // The start of the key, so it can be recognised without the rest.
            $table->string('prefix', 20);
            $table->char('hash', 64)->unique();
            $table->unsignedBigInteger('requests')->default(0);
            $table->timestamp('last_used_at')->nullable();
            $table->string('last_origin')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('api_keys');
    }
};
