<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * What each person has read in the enquiries and applications inboxes. A
 * message is unread until they open it, unless it arrived before their read
 * line: the moment they last marked everything read, or, before that ever
 * happened, when they joined.
 */
class InboxReads
{
    public const BOXES = ['enquiries', 'applications'];

    public static function line(User $user, string $box): Carbon
    {
        $seen = DB::table('inbox_views')->where('user_id', $user->id)->where('box', $box)->value('seen_at');

        return $seen ? Carbon::parse($seen) : $user->created_at;
    }

    /** Narrows a query of the box's messages to the ones this person has not read. */
    public static function unread(Builder $query, User $user, string $box): Builder
    {
        $table = $query->getModel()->getTable();

        return $query
            ->where("{$table}.created_at", '>', self::line($user, $box))
            ->whereNotIn("{$table}.id", DB::table('inbox_reads')->where('user_id', $user->id)->where('box', $box)->select('item_id'));
    }

    /**
     * The ids among these messages that this person has not read.
     *
     * @param  iterable<\Illuminate\Database\Eloquent\Model>  $items
     * @return array<int, int>
     */
    public static function unreadIds(iterable $items, User $user, string $box): array
    {
        $line = self::line($user, $box);
        $newer = collect($items)->filter(fn ($item) => $item->created_at && $item->created_at->greaterThan($line))->pluck('id');
        if ($newer->isEmpty()) {
            return [];
        }
        $read = DB::table('inbox_reads')->where('user_id', $user->id)->where('box', $box)->whereIn('item_id', $newer)->pluck('item_id');

        return $newer->diff($read)->values()->all();
    }

    public static function markRead(User $user, string $box, int $id): void
    {
        DB::table('inbox_reads')->insertOrIgnore(['user_id' => $user->id, 'box' => $box, 'item_id' => $id, 'read_at' => now()]);
    }

    public static function markUnread(User $user, string $box, int $id): void
    {
        DB::table('inbox_reads')->where('user_id', $user->id)->where('box', $box)->where('item_id', $id)->delete();
    }

    /** Everything in the box so far is read: move the line to now. */
    public static function markAllRead(User $user, string $box): void
    {
        DB::table('inbox_views')->updateOrInsert(['user_id' => $user->id, 'box' => $box], ['seen_at' => now()]);
        DB::table('inbox_reads')->where('user_id', $user->id)->where('box', $box)->delete();
    }
}
