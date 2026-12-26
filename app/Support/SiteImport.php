<?php

namespace App\Support;

use App\Models\MediaLibrary;
use App\Models\Site;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Brings a site's export (see Sites::export) into another install: the way a
 * self-hosted site moves to TuxCMS Cloud, or back. Every row gets a new id on
 * the way in, and whatever pointed at the old id is pointed at the new one.
 * Uploads are added to the site's media library again, and their addresses
 * are rewritten wherever the content uses them.
 */
class SiteImport
{
    /** Settings that describe the old install, not the site. */
    private const SETTINGS_LEFT_BEHIND = ['last_published_at', 'web3forms_access_key'];

    /** Old id => new id, per table. */
    private array $ids = [];

    /** Old upload address => new one. */
    private array $addresses = [];

    /** How many rows went in, per table. */
    private array $counts = [];

    private function __construct(private Site $site, private array $export, private ?string $uploads) {}

    /**
     * @param  array<string, mixed>  $export  A decoded export file.
     * @param  string|null  $uploads  The old install's storage/app/public folder; without it, uploads are skipped.
     * @return array<string, int> How many rows went in, per table.
     */
    public static function run(Site $site, array $export, ?string $uploads = null): array
    {
        if (! is_array($export['tables'] ?? null)) {
            throw new RuntimeException('This is not a TuxCMS export file.');
        }

        $import = new self($site, $export, $uploads);

        if ($import->holdsContent()) {
            throw new RuntimeException('This site already has pages or posts. Import into an empty site.');
        }

        // The schema first: a broken one stops the import before anything is written.
        if (is_array($export['schema'] ?? null)) {
            SiteSchema::save($site, $export['schema']);
        }

        // Uploads next: they are files, and the content needs their new addresses.
        $import->uploads();

        DB::transaction(fn () => $import->rows());

        EdgeCache::forget($site->id);

        return $import->counts;
    }

    private function holdsContent(): bool
    {
        return DB::table('pages')->where('site_id', $this->site->id)->exists()
            || DB::table('posts')->where('site_id', $this->site->id)->exists();
    }

    private function uploads(): void
    {
        $this->counts['media'] = 0;

        if ($this->uploads === null) {
            return;
        }

        app(CurrentSite::class)->run($this->site, function (): void {
            $library = MediaLibrary::singleton();

            // Where each upload was served from, as the export recorded it.
            $served = [];
            foreach ($this->export['uploads'] ?? [] as $upload) {
                $served[$upload['id']] = dirname((string) parse_url((string) $upload['url'], PHP_URL_PATH)).'/';
            }

            foreach ($this->table('media') as $row) {
                $old = $served[$row['id']] ?? '/storage/'.$row['id'].'/';
                $file = rtrim($this->uploads, '/').'/'.ltrim(substr($old, strlen('/storage/')), '/').$row['file_name'];
                if (! str_starts_with($old, '/storage/') || ! is_file($file)) {
                    continue;
                }

                $media = $library->addMedia($file)
                    ->preservingOriginal()
                    ->usingName((string) $row['name'])
                    ->usingFileName((string) $row['file_name'])
                    ->withCustomProperties($this->decoded($row['custom_properties'] ?? null))
                    ->toMediaCollection($row['collection_name'] ?: 'library');

                $new = dirname((string) parse_url($media->getUrl(), PHP_URL_PATH)).'/';
                $this->addresses[$old] = $new;
                // Inside JSON columns the slashes are escaped.
                $this->addresses[str_replace('/', '\/', $old)] = str_replace('/', '\/', $new);
                $this->counts['media']++;
            }
        });
    }

    private function rows(): void
    {
        $this->copy('authors');

        // Pages point at each other, so parents are set once every page has its new id.
        $this->copy('pages', ['parent_id' => null, 'author_id' => null]);
        foreach ($this->table('pages') as $row) {
            if ($row['parent_id'] !== null && isset($this->ids['pages'][$row['parent_id']])) {
                DB::table('pages')->where('id', $this->ids['pages'][$row['id']])->update(['parent_id' => $this->ids['pages'][$row['parent_id']]]);
            }
        }

        $this->copy('page_sections', [], ['page_id' => 'pages']);
        $this->copy('posts', ['created_by' => null], ['author_id' => 'authors']);
        $this->copy('job_posts', ['author_id' => null]);
        $this->copy('job_applications', [], ['job_post_id' => 'job_posts']);
        $this->copy('enquiries');
        $this->copy('waitlist_signups');
        $this->copy('tags');

        $this->seos();
        $this->taggables();
        $this->settings();
    }

    /**
     * Copies a table's rows onto the site under new ids.
     *
     * @param  array<string, mixed>  $set  Columns given a fixed value: people's accounts do not move with a site.
     * @param  array<string, string>  $points  Column => the table whose new ids it must follow.
     */
    private function copy(string $table, array $set = [], array $points = []): void
    {
        $this->ids[$table] = [];
        $this->counts[$table] = 0;

        foreach ($this->table($table) as $row) {
            $old = $row['id'];
            unset($row['id']);

            foreach ($points as $column => $target) {
                if (($row[$column] ?? null) === null) {
                    continue;
                }
                // A row whose owner did not come along is left out.
                if (! isset($this->ids[$target][$row[$column]])) {
                    continue 2;
                }
                $row[$column] = $this->ids[$target][$row[$column]];
            }

            $this->ids[$table][$old] = DB::table($table)->insertGetId([...$this->moved($row), ...$set, 'site_id' => $this->site->id]);
            $this->counts[$table]++;
        }
    }

    private function seos(): void
    {
        $tables = ['App\Models\Page' => 'pages', 'App\Models\Post' => 'posts', 'App\Models\JobPost' => 'job_posts'];
        $this->counts['seos'] = 0;

        foreach ($this->table('seos') as $row) {
            $new = $this->ids[$tables[$row['seoable_type']] ?? ''][$row['seoable_id']] ?? null;
            if ($new === null) {
                continue;
            }

            unset($row['id']);
            DB::table('seos')->insert([...$this->moved($row), 'seoable_id' => $new, 'site_id' => $this->site->id]);
            $this->counts['seos']++;
        }
    }

    private function taggables(): void
    {
        foreach ($this->export['taggables'] ?? [] as $row) {
            $row = (array) $row;
            $tag = $this->ids['tags'][$row['tag_id']] ?? null;
            $post = $row['taggable_type'] === 'App\Models\Post' ? ($this->ids['posts'][$row['taggable_id']] ?? null) : null;

            if ($tag !== null && $post !== null) {
                DB::table('taggables')->insert(['tag_id' => $tag, 'taggable_type' => $row['taggable_type'], 'taggable_id' => $post]);
            }
        }
    }

    /** Settings are kept by key, so the new site's own rows are replaced, not doubled. */
    private function settings(): void
    {
        $this->counts['settings'] = 0;

        foreach ($this->table('settings') as $row) {
            if (in_array($row['key'], self::SETTINGS_LEFT_BEHIND, true)) {
                continue;
            }

            unset($row['id']);
            $row = $this->moved($row);
            DB::table('settings')->updateOrInsert(['site_id' => $this->site->id, 'key' => $row['key']], $row);
            $this->counts['settings']++;
        }
    }

    /** @return list<array<string, mixed>> */
    private function table(string $name): array
    {
        return array_map(fn ($row) => (array) $row, (array) ($this->export['tables'][$name] ?? []));
    }

    /** A row with its upload addresses pointed at the new files. */
    private function moved(array $row): array
    {
        unset($row['site_id']);

        if ($this->addresses === []) {
            return $row;
        }

        return array_map(fn ($value) => is_string($value) ? strtr($value, $this->addresses) : $value, $row);
    }

    private function decoded(mixed $json): array
    {
        $value = is_string($json) ? json_decode($json, true) : $json;

        return is_array($value) ? $value : [];
    }
}
