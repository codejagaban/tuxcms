<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/**
 * A read-only key for a site built elsewhere. Keys are looked up by their
 * SHA-256 hash. The site's one public key is also kept, encrypted, because it
 * is meant for browser code and must be copyable again; a secret (preview) key
 * is shown once, when made, and never stored.
 */
class ApiKey extends Model
{
    /** Reads published content only. Safe to use in a browser. */
    public const CONTENT = 'content';

    /** Also reads drafts, for a preview mode. Keep it on a server. */
    public const PREVIEW = 'preview';

    public const KINDS = [self::CONTENT, self::PREVIEW];

    protected $fillable = ['name', 'kind', 'created_by'];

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
     * Make a key and return it with the key itself, which is never stored.
     *
     * @return array{0: self, 1: string}
     */
    public static function issue(string $name, string $kind = self::CONTENT, ?int $createdBy = null): array
    {
        $plain = ($kind === self::PREVIEW ? 'tux_pre_' : 'tux_pub_').Str::random(40);

        $key = new self(['name' => $name, 'kind' => $kind, 'created_by' => $createdBy]);
        $key->prefix = substr($plain, 0, 12);
        $key->last_four = substr($plain, -4);
        $key->hash = hash('sha256', $plain);
        // Only a public key may be read back; a preview key unlocks drafts.
        $key->secret = $kind === self::CONTENT ? $plain : null;
        $key->save();

        return [$key, $plain];
    }

    /** The site's public key, made the first time anyone asks for it. */
    public static function publicKey(): self
    {
        return static::where('kind', self::CONTENT)->whereNotNull('secret')->oldest('id')->first()
            ?? self::issue('Public key')[0];
    }

    /** How a key is shown in a list: "e3cb···cdc9". */
    public function masked(): string
    {
        return substr($this->prefix, 8, 4).'···'.($this->last_four ?? '');
    }

    public static function findByPlain(?string $plain): ?self
    {
        if (! is_string($plain) || ! str_starts_with($plain, 'tux_')) {
            return null;
        }

        return static::where('hash', hash('sha256', $plain))->first();
    }

    public function readsDrafts(): bool
    {
        return $this->kind === self::PREVIEW;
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
