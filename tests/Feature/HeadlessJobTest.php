<?php

namespace Tests\Feature;

use App\Models\JobPost;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** A site built elsewhere reads the open vacancies without signing in. */
class HeadlessJobTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withApiKey();
    }

    private function job(string $slug, array $attributes = []): JobPost
    {
        return JobPost::create([
            'title' => ucfirst($slug), 'slug' => $slug, 'location' => 'Leeds', 'summary' => 'Short.',
            'description' => 'Long.', 'responsibilities' => ['Lead'], 'essential' => [], 'desirable' => [], 'benefits' => [],
            'application_email' => 'jobs@example.com', 'status' => 'published', 'published_at' => now()->subDay(), ...$attributes,
        ]);
    }

    public function test_open_jobs_are_listed_and_drafts_and_closed_ones_are_not(): void
    {
        $this->job('nurse');
        $this->job('draft', ['status' => 'draft']);
        $this->job('closed', ['closes_at' => now()->subDay()]);

        $response = $this->getJson('/api/v1/public/jobs')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.slug', 'nurse')
            ->assertJsonPath('data.0.path', '/careers/nurse/');
        $this->assertArrayNotHasKey('description', $response->json('data.0'));
        $this->assertStringNotContainsString('jobs@example.com', $response->getContent());
    }

    public function test_one_job_comes_in_full_without_where_applications_are_sent(): void
    {
        $this->job('nurse');
        $this->job('closed', ['closes_at' => now()->subDay()]);

        $response = $this->getJson('/api/v1/public/jobs/nurse')->assertOk()
            ->assertJsonPath('data.description', 'Long.')
            ->assertJsonPath('data.responsibilities', ['Lead']);
        $this->assertStringNotContainsString('jobs@example.com', $response->getContent());
        $this->getJson('/api/v1/public/jobs/closed')->assertNotFound();
    }
}
