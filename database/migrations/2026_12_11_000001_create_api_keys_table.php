<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The keys a site built elsewhere (Next.js, Astro) reads content with. Only a
 * hash of each key is kept; the key itself is shown once, when it is made.
 * Each key counts its requests and remembers the last site that called it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('api_keys', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100);
            // "content" reads what is published; "preview" may also read drafts.
            $table->string('kind', 16)->default('content');
            // The start of the key, so a person can tell their keys apart.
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
