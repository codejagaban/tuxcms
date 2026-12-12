<?php

namespace App\Models;

use App\Models\Concerns\BelongsToSite;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class JobApplication extends Model
{
    use BelongsToSite;

    protected $fillable = [
        'job_post_id', 'name', 'email', 'phone', 'cover_letter',
        'cv_path', 'cv_name', 'delivery_status', 'emailed_at', 'spam_reason',
    ];

    protected $casts = ['emailed_at' => 'datetime'];

    public function jobPost()
    {
        return $this->belongsTo(JobPost::class);
    }

    /** Delete the application for good, with its uploaded CV. */
    public function deleteWithCv(): void
    {
        if ($this->cv_path) {
            Storage::disk('local')->delete($this->cv_path);
        }

        $this->delete();
    }
}
