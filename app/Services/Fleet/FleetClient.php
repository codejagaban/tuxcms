<?php

namespace App\Services\Fleet;

use App\Models\Deployment;
use App\Support\Fleet;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * The control panel's side of the link: signed requests to an install.
 * Failures come back as a RuntimeException with a sentence the panel can show.
 */
class FleetClient
{
    private const TIMEOUT = 8;

    /** Asks an install how it is and keeps the answer, or the failure. */
    public function check(Deployment $deployment): Deployment
    {
        try {
            $status = $this->send($deployment, 'GET', 'api/v1/fleet/status');
            $deployment->fill(['last_status' => $status, 'last_error' => null]);
        } catch (RuntimeException $e) {
            $deployment->fill(['last_error' => $e->getMessage()]);
        }

        $deployment->last_checked_at = now();
        $deployment->save();

        return $deployment;
    }

    /** Only reads the status, for checking a deployment before it is saved. */
    public function probe(Deployment $deployment): array
    {
        return $this->send($deployment, 'GET', 'api/v1/fleet/status');
    }

    /** @return array{url: string, created_owner: bool} */
    public function entry(Deployment $deployment): array
    {
        return $this->send($deployment, 'POST', 'api/v1/fleet/entry');
    }

    /**
     * Passes a request on to an install as it is, and hands back its status
     * and body, so the site's own validation errors reach the panel intact.
     *
     * @return array{0: int, 1: array}
     */
    public function forward(Deployment $deployment, string $method, string $path, ?array $data = null): array
    {
        $response = $this->request($deployment, $method, $path, $data);

        if ($response->status() === 404 && ! is_array($response->json('data'))) {
            throw new RuntimeException('The site did not find that. The person may be gone already, or the site runs a release without this part of the panel.');
        }

        if ($response->serverError() || ! is_array($response->json())) {
            throw new RuntimeException("The site answered with an error ({$response->status()}).");
        }

        return [$response->status(), $response->json()];
    }

    private function request(Deployment $deployment, string $method, string $path, ?array $data = null): Response
    {
        $body = $data === null ? '' : json_encode($data);
        $headers = Fleet::headers($deployment->key, $method, $path, $body);

        try {
            return Http::acceptJson()->timeout(self::TIMEOUT)->withHeaders($headers)
                ->withBody($body, 'application/json')
                ->send($method, $deployment->endpoint($path));
        } catch (ConnectionException) {
            throw new RuntimeException('Could not reach the site. Check its address and that it is up.');
        }
    }

    private function send(Deployment $deployment, string $method, string $path): array
    {
        $response = $this->request($deployment, $method, $path);

        if ($response->status() === 404) {
            throw new RuntimeException('The site turned the panel away. Check the fleet key, and that the site runs a TuxCMS release with the control panel link.');
        }

        if ($response->failed() || ! is_array($response->json('data'))) {
            throw new RuntimeException("The site answered with an error ({$response->status()}).");
        }

        return $response->json('data');
    }
}
