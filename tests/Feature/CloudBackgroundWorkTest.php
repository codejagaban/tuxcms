<?php

namespace Tests\Feature;

use App\Models\ApiKey;
use App\Models\Enquiry;
use App\Models\JobApplication;
use App\Models\JobPost;
use App\Models\Site;
use App\Support\CurrentSite;
use App\Support\Sites;
use App\Support\SpamFilter;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** What runs outside a request in TuxCMS Cloud: routine jobs per site, and the commands it has no use for. */
class CloudBackgroundWorkTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        config(['tuxcms.cloud' => true]);
    }

    public function test_held_spam_is_pruned_on_every_site(): void
    {
        $sites = [Site::first(), Site::create(['name' => 'Second'])];

        foreach ($sites as $site) {
            app(CurrentSite::class)->run($site, function () {
                Enquiry::forceCreate(['type' => 'contact', 'name' => 'Old spam', 'email' => 'a@example.com', 'delivery_status' => 'spam', 'created_at' => now()->subDays(40)]);
                Enquiry::forceCreate(['type' => 'contact', 'name' => 'Kept', 'email' => 'a@example.com', 'delivery_status' => 'sent', 'created_at' => now()->subDays(40)]);
            });
        }

        $this->artisan('spam:prune')->assertSuccessful();

        foreach ($sites as $site) {
            $this->assertSame(['Kept'], app(CurrentSite::class)->run($site, fn () => Enquiry::pluck('name')->all()));
        }
    }

    public function test_theme_and_build_commands_refuse(): void
    {
        $this->artisan('site:build')->assertFailed();
        $this->artisan('theme:install')->assertFailed();
        $this->artisan('media:import-theme')->assertFailed();
    }

    public function test_a_cv_is_kept_in_its_site_folder_and_goes_with_the_site(): void
    {
        Storage::fake('local');
        Mail::fake();
        $site = Site::create(['name' => 'Hiring']);
        [$plain, $job] = app(CurrentSite::class)->run($site, fn () => [
            ApiKey::issue('Website')[1],
            JobPost::create(['title' => 'Manager', 'slug' => 'manager', 'summary' => 'Lead', 'status' => 'published', 'published_at' => now()]),
        ]);

        $this->withToken($plain)->postJson('/api/v1/job-applications', [
            'job' => $job->slug, 'name' => 'Jane', 'email' => 'jane@example.com', 'cover_letter' => 'Hello.',
            'form_token' => SpamFilter::issueToken(time() - 60),
            'cv' => UploadedFile::fake()->create('cv.pdf', 50, 'application/pdf'),
        ])->assertCreated();

        $path = app(CurrentSite::class)->run($site, fn () => JobApplication::sole()->cv_path);
        $this->assertStringStartsWith("sites/{$site->id}/job-applications/", $path);
        Storage::disk('local')->assertExists($path);

        Sites::delete($site);
        Storage::disk('local')->assertMissing($path);
    }
}
