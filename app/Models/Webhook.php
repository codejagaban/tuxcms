<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;

/**
 * An address Publish calls so a site built elsewhere rebuilds. With areas
 * set, it is called only when one of them changed; see App\Support\PublishHooks.
 */
class Webhook extends Model
{
    use BelongsToSite;

    /** The areas a webhook can follow; "site" changes reach every webhook. */
    public const AREAS = ['pages', 'posts', 'jobs'];

    protected $fillable = ['name', 'url', 'areas'];

    protected $hidden = ['url'];

    protected function casts(): array
    {
        return [
            'url' => 'encrypted',
            'areas' => 'array',
            'last_called_at' => 'datetime',
            'last_status' => 'integer',
        ];
    }

    /**
     * Whether a publish that changed these areas should call it. A publish
     * with nothing recorded, or with a site-wide change, calls everything.
     *
     * @param  array<int, string>  $changed
     */
    public function wants(array $changed): bool
    {
        if (empty($this->areas) || $changed === [] || in_array('site', $changed, true)) {
            return true;
        }

        return array_intersect($this->areas, $changed) !== [];
    }

    /** The address with its path cut short, since paths often hold a secret. */
    public function maskedUrl(): string
    {
        $parts = parse_url($this->url);
        $path = $parts['path'] ?? '';

        return ($parts['host'] ?? '').(strlen($path) > 14 ? substr($path, 0, 14).'…' : $path);
    }

    /** True for an https address that does not point inside this server's network. */
    public static function allowed(string $url): bool
    {
        $parts = parse_url($url);
        if (($parts['scheme'] ?? null) !== 'https' || empty($parts['host']) || isset($parts['user'])) {
            return false;
        }

        $host = strtolower(trim($parts['host'], '[]'));
        if ($host === 'localhost' || preg_match('/\.(localhost|local|internal|lan|home\.arpa)$/', $host) || ! str_contains($host, '.') && ! filter_var($host, FILTER_VALIDATE_IP)) {
            return false;
        }

        if (filter_var($host, FILTER_VALIDATE_IP)) {
            return (bool) filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
        }

        return true;
    }
}
