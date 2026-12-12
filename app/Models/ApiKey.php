<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * A read-only key for a site built elsewhere, looked up by its SHA-256 hash.
 *
 * The public key reads published content. It is meant for browser code, so it
 * is also kept encrypted and can be copied again from the dashboard.
 *
 * The preview key reads drafts too. It belongs on the other site's server, so
 * only its hash is kept: it is shown once, when it is made or replaced.
 */
class ApiKey extends Model
{
    use BelongsToSite;

    public const PUBLIC = 'public';

    public const PREVIEW = 'preview';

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
     * Make a key and return it with the key itself.
     *
     * @return array{0: self, 1: string}
     */
    public static function issue(string $name, ?int $createdBy = null, string $kind = self::PUBLIC): array
    {
        $plain = ($kind === self::PREVIEW ? 'tux_prv_' : 'tux_pub_').Str::random(40);

        $key = new self(['name' => $name, 'kind' => $kind, 'created_by' => $createdBy]);
        $key->prefix = substr($plain, 0, 12);
        $key->hash = hash('sha256', $plain);
        // Only the public key can be shown again.
        $key->secret = $kind === self::PUBLIC ? $plain : null;
        $key->save();

        return [$key, $plain];
    }

    /** The site's public key, made the first time anyone asks for it. */
    public static function publicKey(): self
    {
        return static::where('kind', self::PUBLIC)->whereNotNull('secret')->oldest('id')->first()
            ?? self::issue('Public key')[0];
    }

    /** The site's preview key, if one has been made. */
    public static function previewKey(): ?self
    {
        return static::where('kind', self::PREVIEW)->latest('id')->first();
    }

    /**
     * Make a new preview key and switch off the one before it, at once.
     *
     * @return array{0: self, 1: string}
     */
    public static function replacePreviewKey(?int $createdBy = null): array
    {
        return DB::transaction(function () use ($createdBy) {
            static::where('kind', self::PREVIEW)->delete();

            return self::issue('Preview key', $createdBy, self::PREVIEW);
        });
    }

    public function isPreview(): bool
    {
        return $this->kind === self::PREVIEW;
    }

    public static function findByPlain(?string $plain): ?self
    {
        if (! is_string($plain) || ! str_starts_with($plain, 'tux_')) {
            return null;
        }

        // Looked up on every site: the key is what says which site is asking.
        return static::withoutGlobalScope('site')->where('hash', hash('sha256', $plain))->first();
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
        static::withoutGlobalScope('site')->whereKey($this->id)->increment('requests', 1, $values);
    }
}
