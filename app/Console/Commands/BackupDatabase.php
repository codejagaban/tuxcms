<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Writes the whole database to one gzipped SQL file in storage/app/backups,
 * and keeps the newest few. With a `backups` disk set up (S3-compatible, in
 * config/filesystems.php), each file is copied there as well, so a backup
 * outlives the server it was made on.
 *
 * It is written in PHP, not run through mysqldump, because some shared
 * hosts switch off starting other programs. Uploaded files are not part of
 * it; they sit on their own disk.
 */
class BackupDatabase extends Command
{
    public const KEEP = 14;

    protected $signature = 'tuxcms:backup {--keep= : How many backups to keep here}';

    protected $description = 'Back up the database to storage/app/backups';

    public function handle(): int
    {
        $folder = storage_path('app/backups');
        if (! is_dir($folder)) {
            mkdir($folder, 0700, true);
        }

        $name = 'tuxcms-'.now()->format('Y-m-d-His').'.sql.gz';
        $path = $folder.'/'.$name;
        $file = gzopen($path, 'wb6');

        try {
            $this->dump(fn (string $line) => gzwrite($file, $line));
        } catch (\Throwable $e) {
            gzclose($file);
            @unlink($path);
            $this->error('Backup failed: '.$e->getMessage());

            return self::FAILURE;
        }

        gzclose($file);
        @chmod($path, 0600);

        if (config('filesystems.disks.backups')) {
            Storage::disk('backups')->putFileAs('', $path, $name);
        }

        $this->prune($folder, (int) ($this->option('keep') ?? self::KEEP));
        $this->info("Backed up to storage/app/backups/{$name} (".round(filesize($path) / 1024).' KB).');

        return self::SUCCESS;
    }

    /** Every table's structure, then its rows, as SQL. */
    private function dump(callable $write): void
    {
        $connection = DB::connection();
        $pdo = $connection->getPdo();
        $mysql = $connection->getDriverName() === 'mysql';
        $quote = fn (string $name) => $mysql ? "`{$name}`" : "\"{$name}\"";

        $write('-- TuxCMS backup, '.now()->toIso8601String()."\n");
        if ($mysql) {
            $write("SET FOREIGN_KEY_CHECKS=0;\nSET NAMES utf8mb4;\n");
        }

        foreach ($this->tables($mysql) as $table) {
            $create = $mysql
                ? (array) DB::selectOne("SHOW CREATE TABLE `{$table}`")
                : ['sql' => DB::selectOne("select sql from sqlite_master where type = 'table' and name = ?", [$table])->sql];

            $write("\nDROP TABLE IF EXISTS {$quote($table)};\n".end($create).";\n");

            foreach (DB::table($table)->cursor() as $row) {
                $values = array_map(fn ($value) => match (true) {
                    $value === null => 'NULL',
                    is_int($value), is_float($value) => (string) $value,
                    default => $pdo->quote((string) $value),
                }, (array) $row);

                $write("INSERT INTO {$quote($table)} VALUES (".implode(', ', $values).");\n");
            }
        }

        if ($mysql) {
            $write("\nSET FOREIGN_KEY_CHECKS=1;\n");
        }
    }

    /** @return list<string> */
    private function tables(bool $mysql): array
    {
        if ($mysql) {
            return array_map(fn ($row) => array_values((array) $row)[0], DB::select("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'"));
        }

        return array_map(fn ($row) => $row->name, DB::select("select name from sqlite_master where type = 'table' and name not like 'sqlite_%' order by name"));
    }

    /** Keeps the newest backups here and deletes the rest. */
    private function prune(string $folder, int $keep): void
    {
        $files = glob($folder.'/tuxcms-*.sql.gz') ?: [];
        rsort($files);

        foreach (array_slice($files, max(1, $keep)) as $old) {
            @unlink($old);
        }
    }
}
