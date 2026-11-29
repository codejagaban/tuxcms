<?php

namespace App\Support;

/**
 * The PHP that runs artisan in a child process (an update, an install).
 * TUXCMS_PHP_BINARY when set; else /usr/local/bin/php where it exists, which
 * on cPanel is the wrapper that brings the site's extensions (the web side's
 * own PHP, lsphp, cannot run artisan); else the PHP running now.
 */
class Php
{
    public static function binary(): string
    {
        return config('tuxcms.releases.php')
            ?: (is_executable('/usr/local/bin/php') ? '/usr/local/bin/php' : PHP_BINARY);
    }
}
