<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;

/**
 * The mailbox this site sends its emails through: a server, a login and the
 * address mail goes out from. Each site has at most one. The password is
 * encrypted with the app key and never leaves the server.
 */
class MailSetting extends Model
{
    use BelongsToSite;

    /** SSL from the start (port 465), or STARTTLS (port 587). Nothing is sent unencrypted. */
    public const SECURITY = ['ssl', 'starttls'];

    protected $fillable = ['host', 'port', 'security', 'username', 'password', 'from_address'];

    protected $hidden = ['password'];

    protected function casts(): array
    {
        return [
            'port' => 'integer',
            'password' => 'encrypted',
        ];
    }

    public static function current(): ?self
    {
        return static::query()->latest('id')->first();
    }

    /** The address mail goes out from: the one chosen, else the mailbox itself. */
    public function sender(): string
    {
        return $this->from_address ?: $this->username;
    }
}
