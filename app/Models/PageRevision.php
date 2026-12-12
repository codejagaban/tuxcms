<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;

class PageRevision extends Model
{
    use BelongsToSite;

    protected $fillable = ['page_id', 'user_id', 'content_hash', 'snapshot'];

    protected $casts = ['snapshot' => 'array'];

    public function page()
    {
        return $this->belongsTo(Page::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
