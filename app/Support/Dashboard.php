<?php

namespace App\Support;

/** Addresses in the dashboard, for links in emails. */
class Dashboard
{
    public static function url(string $path = ''): string
    {
        return rtrim(config('app.url'), '/').'/admin'.$path;
    }
}
