<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('waitlist_signups', function (Blueprint $table) {
            $table->id();
            // One place on the list for each address, kept in lower case.
            $table->string('email')->unique();
            $table->string('name')->nullable();
            // The page the form was on, when the browser said.
            $table->string('source')->nullable();
            // Set while the spam filter is holding it: not on the list yet.
            $table->string('spam_reason')->nullable();
            $table->timestamps();
        });

        // Until now a waitlist form had to post as an enquiry of the kind
        // `waitlist`. Those move here, the earliest for each address.
        $seen = [];
        foreach (DB::table('enquiries')->where('type', 'waitlist')->orderBy('created_at')->orderBy('id')->get() as $enquiry) {
            $email = strtolower(trim((string) $enquiry->email));
            $held = $enquiry->delivery_status === 'spam';

            if (isset($seen[$email])) {
                // A later one that was not held shows the earlier was real.
                if (! $held) {
                    DB::table('waitlist_signups')->where('email', $email)->update(['spam_reason' => null]);
                }

                continue;
            }

            $seen[$email] = true;
            DB::table('waitlist_signups')->insert([
                'email' => $email,
                // Those forms asked for no name and sent a stand-in.
                'name' => strtolower(trim((string) $enquiry->name)) === 'waitlist' ? null : $enquiry->name,
                'spam_reason' => $held ? ($enquiry->spam_reason ?: 'Held as spam') : null,
                'created_at' => $enquiry->created_at,
                'updated_at' => $enquiry->updated_at,
            ]);
        }

        DB::table('enquiries')->where('type', 'waitlist')->delete();
    }

    public function down(): void
    {
        Schema::dropIfExists('waitlist_signups');
    }
};
