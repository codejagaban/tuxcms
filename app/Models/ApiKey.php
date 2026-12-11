<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * The site's public key: read-only, for a site built elsewhere. It is looked
 * up by its SHA-256 hash, and also kept encrypted, because it is meant for
 * browser code and must be copyable again from the dashboard.
 */
class ApiKey extends Model
{
    protected $fillable = ['name', 'created_by'];

    protected $hidden = ['hash', 'secret'];

    protected function casts(): array
    {
        return [
            'requests' => 'integer',
            'last_used_at' => 'datetime',
            'secret' => 'encrypted',
        ];
    }

    /**
     * Make a key and return it with the key itself.
     *
     * @return array{0: self, 1: string}
     */
    public static function issue(string $name, ?int $createdBy = null): array
    {
        $plain = 'tux_pub_'.Str::random(40);

        $key = new self(['name' => $name, 'created_by' => $createdBy]);
        $key->prefix = substr($plain, 0, 12);
        $key->hash = hash('sha256', $plain);
        $key->secret = $plain;
        $key->save();

        return [$key, $plain];
    }

    /** The site's public key, made the first time anyone asks for it. */
    public static function publicKey(): self
    {
        return static::whereNotNull('secret')->oldest('id')->first()
            ?? self::issue('Public key')[0];
    }

    public static function findByPlain(?string $plain): ?self
    {
        if (! is_string($plain) || ! str_starts_with($plain, 'tux_')) {
            return null;
        }

        return static::where('hash', hash('sha256', $plain))->first();
    }

    /**
     * Count one request, and remember the site that made it when the request
     * says (a browser sends its Origin; a server build usually sends none).
     */
    public function recordUse(?string $origin): void
    {
        $values = ['last_used_at' => now()];
        if ($origin !== null) {
            $values['last_origin'] = $origin;
        }

        // One UPDATE, so two requests at once cannot lose a count.
        static::whereKey($this->id)->increment('requests', 1, $values);
    }
}
