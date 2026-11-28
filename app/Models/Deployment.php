<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** An install of TuxCMS that the control panel manages; see App\Support\Fleet. */
class Deployment extends Model
{
    protected $fillable = ['name', 'url', 'key', 'last_status', 'last_error', 'last_checked_at'];

    protected $hidden = ['key'];

    protected function casts(): array
    {
        return [
            'key' => 'encrypted',
            'last_status' => 'array',
            'last_checked_at' => 'datetime',
        ];
    }

    /** The address below the install's root, such as "api/v1/fleet/status". */
    public function endpoint(string $path): string
    {
        return rtrim($this->url, '/').'/'.ltrim($path, '/');
    }
}
