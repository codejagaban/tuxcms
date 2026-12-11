<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The public key is meant to sit in browser code, so it is kept (encrypted)
 * and can be copied again at any time. Every key also keeps its last four
 * characters, so a secret key can be shown as "e3cb···cdc9".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('api_keys', function (Blueprint $table) {
            $table->text('secret')->nullable()->after('hash');
            $table->char('last_four', 4)->nullable()->after('prefix');
        });
    }

    public function down(): void
    {
        Schema::table('api_keys', function (Blueprint $table) {
            $table->dropColumn(['secret', 'last_four']);
        });
    }
};
