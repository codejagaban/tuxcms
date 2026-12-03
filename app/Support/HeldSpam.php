<?php

namespace App\Support;

use App\Http\Controllers\Api\V1\EnquiryController;
use App\Http\Controllers\Api\V1\JobApplicationController;
use App\Models\Enquiry;
use App\Models\JobApplication;

/**
 * What this site's spam filter is holding, for the control panel to list,
 * delete or send on across every site. Only held messages can be touched
 * this way: a message that reached the inbox stays the site's own business.
 */
class HeldSpam
{
    /** How many of each kind are listed at once; the rest wait their turn. */
    public const LIMIT = 100;

    /** @return array{data: array<int, array<string, mixed>>, total: int} */
    public static function list(): array
    {
        $enquiries = Enquiry::where('delivery_status', 'spam')->latest()->limit(self::LIMIT)->get()
            ->map(fn (Enquiry $enquiry) => [
                'kind' => 'enquiry',
                'id' => $enquiry->id,
                'name' => $enquiry->name,
                'email' => $enquiry->email,
                'about' => $enquiry->typeLabel(),
                'message' => $enquiry->message,
                'details' => $enquiry->details ?? [],
                'spam_reason' => $enquiry->spam_reason,
                'created_at' => $enquiry->created_at?->toIso8601String(),
            ]);

        $applications = JobApplication::with('jobPost:id,title')->where('delivery_status', 'spam')->latest()->limit(self::LIMIT)->get()
            ->map(fn (JobApplication $application) => [
                'kind' => 'application',
                'id' => $application->id,
                'name' => $application->name,
                'email' => $application->email,
                'about' => 'Application'.($application->jobPost ? ': '.$application->jobPost->title : ''),
                'message' => $application->cover_letter,
                'details' => [],
                'spam_reason' => $application->spam_reason,
                'created_at' => $application->created_at?->toIso8601String(),
            ]);

        return [
            'data' => $enquiries->concat($applications)->sortByDesc('created_at')->values()->all(),
            'total' => Enquiry::where('delivery_status', 'spam')->count() + JobApplication::where('delivery_status', 'spam')->count(),
        ];
    }

    /**
     * Delete the held messages named, of each kind. Anything not held is left alone.
     *
     * @param  array<int, int>  $enquiries
     * @param  array<int, int>  $applications
     */
    public static function delete(array $enquiries, array $applications): int
    {
        $deleted = Enquiry::where('delivery_status', 'spam')->whereIn('id', $enquiries)->delete();

        JobApplication::where('delivery_status', 'spam')->whereIn('id', $applications)
            ->each(function (JobApplication $application) use (&$deleted) {
                $application->deleteWithCv();
                $deleted++;
            });

        return $deleted;
    }

    public static function deleteAll(): int
    {
        return self::delete(
            Enquiry::where('delivery_status', 'spam')->pluck('id')->all(),
            JobApplication::where('delivery_status', 'spam')->pluck('id')->all(),
        );
    }

    /**
     * Send a held message on to the business after all, as the inbox's own
     * "Not spam, send it" does.
     *
     * @return array{status: int, body: array<string, mixed>}
     */
    public static function release(string $kind, int $id): array
    {
        $response = $kind === 'application'
            ? app(JobApplicationController::class)->release(JobApplication::where('delivery_status', 'spam')->findOrFail($id))
            : app(EnquiryController::class)->release(Enquiry::where('delivery_status', 'spam')->findOrFail($id));

        return ['status' => $response->getStatusCode(), 'body' => $response->getData(true)];
    }
}
