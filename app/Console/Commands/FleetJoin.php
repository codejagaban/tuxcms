<?php

namespace App\Console\Commands;

use App\Support\Fleet;
use App\Support\Site;
use Illuminate\Console\Command;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Adds this site to a control panel with a one-time join code from its
 * Deployments screen: makes this site's fleet key if it has none, then hands
 * the panel this site's address, name and key. The panel checks it can reach
 * the site with that key before listing it.
 */
class FleetJoin extends Command
{
    protected $signature = 'fleet:join
                            {panel : The control panel\'s address, such as https://tuxcms.com}
                            {code : The join code from the panel\'s Deployments screen}
                            {--name= : What the panel calls this site (default: the site name)}';

    protected $description = 'Add this site to a control panel with a join code';

    public function handle(): int
    {
        $url = rtrim((string) config('app.url'), '/');
        if (! preg_match('#^https?://[^/]+#', $url) || str_contains($url, 'localhost')) {
            $this->error("APP_URL is {$url}. Set it to this site's public address first, so the panel can reach it.");

            return self::FAILURE;
        }

        if (! ($key = Fleet::key())) {
            $key = Fleet::newKey();
            if (! Fleet::writeKey($key)) {
                $this->error('.env is not writable, so this site cannot keep a fleet key. Fix that and run this again.');

                return self::FAILURE;
            }
            $this->line('Made this site\'s fleet key.');
        }

        $panel = rtrim((string) $this->argument('panel'), '/');

        try {
            $response = Http::acceptJson()->timeout(20)->post("{$panel}/api/v1/fleet/join", [
                'code' => $this->argument('code'),
                'url' => $url,
                'name' => $this->option('name') ?: Site::name(),
                'key' => $key,
            ]);
        } catch (ConnectionException) {
            $this->error("Could not reach the panel at {$panel}.");

            return self::FAILURE;
        }

        if ($response->failed()) {
            $this->error($response->json('message') ?: "The panel said no ({$response->status()}).");

            return self::FAILURE;
        }

        $this->info("Joined. {$panel} now manages ".$response->json('data.name').'.');

        return self::SUCCESS;
    }
}
