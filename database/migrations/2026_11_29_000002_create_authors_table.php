<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * A post's author becomes a name the editor chooses, not the account that
 * happened to create it.
 *
 * Authors are names only. posts.author_id moves from users to authors; the
 * account that created the post is kept in posts.created_by. Every existing
 * post keeps the name it shows today: its creator's name becomes an author.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('authors', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->timestamps();
        });

        Schema::table('posts', function (Blueprint $table) {
            $table->foreignId('created_by')->nullable()->after('author_id')->constrained('users')->nullOnDelete();
        });

        DB::table('posts')->update(['created_by' => DB::raw('author_id')]);

        Schema::table('posts', function (Blueprint $table) {
            $table->dropForeign(['author_id']);
        });

        $names = DB::table('users')->whereIn('id', DB::table('posts')->whereNotNull('created_by')->select('created_by'))->pluck('name', 'id');
        $authors = $names->unique()->mapWithKeys(fn (string $name) => [$name => DB::table('authors')->insertGetId([
            'name' => $name, 'created_at' => now(), 'updated_at' => now(),
        ])]);

        foreach (DB::table('posts')->select('id', 'created_by')->get() as $post) {
            $name = $names[$post->created_by] ?? null;
            DB::table('posts')->where('id', $post->id)->update(['author_id' => $name ? $authors[$name] : null]);
        }

        Schema::table('posts', function (Blueprint $table) {
            $table->foreign('author_id')->references('id')->on('authors')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->dropForeign(['author_id']);
        });

        DB::table('posts')->update(['author_id' => DB::raw('created_by')]);

        Schema::table('posts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('created_by');
            $table->foreign('author_id')->references('id')->on('users')->nullOnDelete();
        });

        Schema::dropIfExists('authors');
    }
};
