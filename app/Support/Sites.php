<?php

namespace App\Support;

use App\Models\ApiKey;
use App\Models\JobApplication;
use App\Models\Media;
use App\Models\Setting;
use App\Models\Site;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/** Making, exporting and deleting a site in TuxCMS Cloud. */
class Sites
{
    /** The most sites one account may make. */
    public const LIMIT = 10;

    /**
     * Every table that holds a site's own rows, in an order they can be
     * deleted in: rows that point at others come before the rows they point at.
     */
    private const TABLES = [
        'page_sections', 'seos', 'page_revisions', 'pages',
        'post_revisions', 'posts', 'authors',
        'job_applications', 'job_posts',
        'enquiries', 'waitlist_signups',
        'settings', 'mail_settings', 'tags', 'media', 'media_libraries',
        'api_keys', 'webhooks', 'site_invites',
        'model_has_roles', 'model_has_permissions',
    ];

    /** Left out of an export: keys, the mailbox password and the inner workings. */
    private const NOT_EXPORTED = ['api_keys', 'mail_settings', 'site_invites', 'model_has_roles', 'model_has_permissions', 'media_libraries', 'page_revisions', 'post_revisions'];

    /** A new site, with its admin, its name and its public API key. */
    public static function create(User $owner, string $name): Site
    {
        return DB::transaction(function () use ($owner, $name) {
            $site = Site::create(['name' => $name]);

            app(CurrentSite::class)->run($site, function () use ($owner, $name) {
                $owner->assignRole('admin');
                Setting::set('site_name', $name);
                ApiKey::publicKey();
            });

            $owner->forceFill(['current_site_id' => $site->id])->save();

            return $site;
        });
    }

    /**
     * Everything the site holds, for its owner to keep: content, inbox,
     * settings and people. Uploads are listed with their addresses.
     *
     * @return array<string, mixed>
     */
    public static function export(Site $site): array
    {
        $tables = [];
        foreach (array_diff(self::TABLES, self::NOT_EXPORTED) as $table) {
            $tables[$table] = DB::table($table)->where('site_id', $site->id)->orderBy('id')->get();
        }

        $people = app(CurrentSite::class)->run($site, fn () => User::whereHas('roles')->with('roles')->orderBy('name')->get()
            ->map(fn (User $user) => ['name' => $user->name, 'email' => $user->email, 'role' => Access::roleOf($user)]));

        $uploads = app(CurrentSite::class)->run($site, fn () => Media::query()->orderBy('id')->get()
            ->map(fn (Media $media) => ['id' => $media->id, 'name' => $media->file_name, 'url' => $media->getUrl()]));

        return [
            'site' => ['id' => $site->id, 'name' => $site->name, 'created_at' => $site->created_at?->toIso8601String()],
            // Its own section types and enquiry kinds; see SiteSchema.
            'schema' => $site->schema,
            'exported_at' => now()->toIso8601String(),
            'people' => $people,
            'uploads' => $uploads,
            'tables' => $tables,
            // Which tags each post carries: a table with no site of its own.
            'taggables' => DB::table('taggables')->whereIn('tag_id', DB::table('tags')->where('site_id', $site->id)->select('id'))->get(),
        ];
    }

    /**
     * Deletes the site and everything it holds, files included. Accounts stay:
     * they may belong to other sites, or make a new one.
     */
    public static function delete(Site $site): void
    {
        EdgeCache::forget($site->id);

        $files = app(CurrentSite::class)->run($site, fn () => JobApplication::query()->pluck('cv_path')->filter()->all());

        // Through the media library, so each upload's copies go too.
        app(CurrentSite::class)->run($site, function () {
            Media::query()->each(fn (Media $media) => $media->delete());
        });

        DB::transaction(function () use ($site) {
            DB::table('pages')->where('site_id', $site->id)->update(['parent_id' => null]);
            DB::table('taggables')->whereIn('tag_id', DB::table('tags')->where('site_id', $site->id)->select('id'))->delete();

            foreach (self::TABLES as $table) {
                DB::table($table)->where('site_id', $site->id)->delete();
            }

            $site->delete();
        });

        try {
            Storage::disk('local')->delete($files);
            Storage::disk('local')->deleteDirectory('sites/'.$site->id);
            Storage::disk(config('media-library.disk_name'))->deleteDirectory('sites/'.$site->id);
        } catch (Throwable) {
            // The rows are gone; a file left behind is found by no one.
        }
    }
}
