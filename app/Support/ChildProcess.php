<?php

namespace App\Support;

use Illuminate\Support\Facades\Process;

/**
 * Runs a command in a process of its own, on hosts that switch off the
 * usual way to.
 *
 * Laravel's Process needs proc_open. Some shared hosts (Hostinger) disable
 * it, and exec, popen and the rest with it, but leave the command-line PHP
 * its pcntl functions. There a child is forked and replaced by /bin/sh,
 * which runs the command with its output sent to a file. The web side has
 * no pcntl, so there only Process works.
 */
class ChildProcess
{
    /** Whether a command can be run here at all. */
    public static function available(): bool
    {
        return function_exists('proc_open') || self::canFork();
    }

    /**
     * Runs $command (a list: the program, then its arguments) in $cwd and
     * waits for it. Returns [exit code, output and errors together].
     *
     * @param  list<string>  $command
     * @return array{0: int, 1: string}
     */
    public static function run(array $command, string $cwd, int $timeout = 600): array
    {
        if (function_exists('proc_open')) {
            $result = Process::path($cwd)->timeout($timeout)->run($command);

            return [$result->exitCode() ?? 1, trim($result->errorOutput() ?: $result->output())];
        }

        if (! self::canFork()) {
            return [127, 'This PHP can start no other program: proc_open and pcntl_fork are both switched off.'];
        }

        return self::runForked($command, $cwd, $timeout);
    }

    /**
     * Starts a shell command in the background, detached from this process,
     * and returns at once. False when it could not be started.
     */
    public static function startDetached(string $shell): bool
    {
        if (function_exists('proc_open')) {
            return Process::run(['/bin/sh', '-c', "({$shell}) </dev/null >/dev/null 2>&1 &"])->successful();
        }

        if (! self::canFork()) {
            return false;
        }

        $pid = pcntl_fork();
        if ($pid === -1) {
            return false;
        }
        if ($pid === 0) {
            // In the child: leave this process's session so it outlives it.
            if (function_exists('posix_setsid')) {
                posix_setsid();
            }
            @pcntl_exec('/bin/sh', ['-c', "({$shell}) </dev/null >/dev/null 2>&1"]);
            self::die();
        }

        return true;
    }

    /** @internal Public so the fork path can be tested on a host that has proc_open. */
    public static function runForked(array $command, string $cwd, int $timeout = 600): array
    {
        $out = tempnam(sys_get_temp_dir(), 'tuxcms-run-');
        $line = 'cd '.escapeshellarg($cwd).' && exec '.implode(' ', array_map('escapeshellarg', $command))
            .' </dev/null >'.escapeshellarg($out).' 2>&1';

        $pid = pcntl_fork();
        if ($pid === -1) {
            @unlink($out);

            return [126, 'Could not fork a process.'];
        }
        if ($pid === 0) {
            @pcntl_exec('/bin/sh', ['-c', $line]);
            self::die();
        }

        $status = 0;
        $deadline = microtime(true) + $timeout;
        while (pcntl_waitpid($pid, $status, WNOHANG) === 0) {
            if (microtime(true) > $deadline) {
                posix_kill($pid, SIGKILL);
                pcntl_waitpid($pid, $status);
                $output = trim((string) @file_get_contents($out));
                @unlink($out);

                return [124, trim($output."\nStopped after {$timeout} seconds.")];
            }
            usleep(50_000);
        }

        $output = trim((string) @file_get_contents($out));
        @unlink($out);
        $code = pcntl_wifexited($status) ? pcntl_wexitstatus($status) : 128 + (int) pcntl_wtermsig($status);

        return [$code, $output];
    }

    private static function canFork(): bool
    {
        return function_exists('pcntl_fork') && function_exists('pcntl_exec') && function_exists('pcntl_waitpid')
            && function_exists('posix_kill');
    }

    /**
     * Ends a forked child whose exec failed, without running this app's
     * shutdown code, which would close the parent's database connection.
     */
    private static function die(): never
    {
        posix_kill(getmypid(), SIGKILL);
        exit(127);
    }
}
