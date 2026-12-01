<?php

namespace Tests\Feature;

use App\Support\ChildProcess;
use PHPUnit\Framework\TestCase;

/**
 * The fork path, used where proc_open is switched off (Hostinger). It runs
 * here too, where proc_open is on, by calling it directly.
 */
class ChildProcessTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (! function_exists('pcntl_fork')) {
            $this->markTestSkipped('This PHP has no pcntl.');
        }
    }

    public function test_a_forked_command_runs_in_its_folder_and_gives_its_output_and_exit_code(): void
    {
        [$code, $output] = ChildProcess::runForked(['/bin/sh', '-c', 'pwd; echo oops >&2; exit 3'], sys_get_temp_dir());

        $this->assertSame(3, $code);
        $this->assertStringContainsString(basename(realpath(sys_get_temp_dir())), $output);
        $this->assertStringContainsString('oops', $output);
    }

    public function test_arguments_reach_the_command_as_they_are(): void
    {
        [$code, $output] = ChildProcess::runForked(['printf', '%s|', "it's", 'a b', '$HOME'], sys_get_temp_dir());

        $this->assertSame(0, $code);
        $this->assertSame("it's|a b|\$HOME|", $output);
    }

    public function test_a_command_that_runs_too_long_is_stopped(): void
    {
        $started = microtime(true);
        [$code, $output] = ChildProcess::runForked(['sleep', '5'], sys_get_temp_dir(), timeout: 1);

        $this->assertSame(124, $code);
        $this->assertStringContainsString('Stopped after 1 seconds', $output);
        $this->assertLessThan(3, microtime(true) - $started);
    }
}
