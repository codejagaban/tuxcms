<?php

namespace App\Console\Commands;

use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\Site;
use App\Models\WaitlistSignup;
use App\Support\CurrentSite;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

/**
 * Held spam is kept for a while so a wrong call can be put right, then
 * removed so it does not pile up. Anything released from the dashboard is
 * no longer marked as spam and is never touched.
 */
class PruneSpam extends Command
{
    public const KEEP_DAYS = 30;

    protected $signature = 'spam:prune {--days= : Delete held submissions older than this many days}';

    protected $description = 'Delete submissions the spam filter has held for too long';

    public function handle(): int
    {
        $before = now()->subDays((int) ($this->option('days') ?? self::KEEP_DAYS));

        // Each site's inbox is pruned in turn; a self-hosted install has one.
        foreach (Site::query()->orderBy('id')->get() as $site) {
            app(CurrentSite::class)->run($site, fn () => $this->prune($site, $before));
        }

        return self::SUCCESS;
    }

    private function prune(Site $site, Carbon $before): void
    {
        $enquiries = Enquiry::where('delivery_status', 'spam')->where('created_at', '<', $before)->delete();

        $applications = 0;
        JobApplication::where('delivery_status', 'spam')->where('created_at', '<', $before)
            ->each(function (JobApplication $application) use (&$applications) {
                // The uploaded CV goes with it.
                if ($application->cv_path) {
                    Storage::disk('local')->delete($application->cv_path);
                }

                $application->delete();
                $applications++;
            });

        $signups = WaitlistSignup::held()->where('created_at', '<', $before)->delete();

        $where = CurrentSite::cloud() ? "{$site->name}: d" : 'D';
        $this->info("{$where}eleted {$enquiries} held enquiries, {$applications} held applications and {$signups} held waitlist addresses.");
    }
}
