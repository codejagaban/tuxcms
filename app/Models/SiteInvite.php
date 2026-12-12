<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

/** An invitation to join a site with a role, until it is accepted or runs out. */
class SiteInvite extends Model
{
    use BelongsToSite;

    /** How long an invitation works, in days. */
    public const DAYS = 7;

    protected $fillable = ['email', 'role', 'invited_by', 'expires_at'];

    protected $hidden = ['token_hash'];

    protected function casts(): array
    {
        return ['expires_at' => 'datetime'];
    }

    /**
     * Invite someone, or send a fresh invitation to someone already invited.
     * Returns the invitation and its token, which goes in the email only.
     *
     * @return array{0: self, 1: string}
     */
    public static function send(string $email, string $role, ?int $invitedBy): array
    {
        $token = Str::random(48);
        $invite = static::firstOrNew(['email' => strtolower(trim($email))]);
        $invite->fill(['role' => $role, 'invited_by' => $invitedBy, 'expires_at' => now()->addDays(self::DAYS)]);
        $invite->token_hash = hash('sha256', $token);
        $invite->save();

        return [$invite, $token];
    }

    /** The open invitation a token is for, on whichever site it is. */
    public static function findByToken(?string $token): ?self
    {
        if (! is_string($token) || $token === '') {
            return null;
        }

        return static::withoutGlobalScope('site')->with('site')
            ->where('token_hash', hash('sha256', $token))
            ->where('expires_at', '>', now())
            ->first();
    }
}
