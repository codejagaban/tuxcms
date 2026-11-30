<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AuthTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('');
    }

    public function test_a_user_can_log_in(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'editor@example.test',
            'password' => 'secret-password',
        ]);

        $response->assertOk()->assertJsonStructure(['data', 'token', 'message']);
    }

    public function test_login_response_carries_no_tenant_keys(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'editor@example.test',
            'password' => 'secret-password',
        ]);

        $response->assertJsonMissingPath('tenants')->assertJsonMissingPath('is_super_admin');
    }

    public function test_bad_credentials_are_rejected_without_leaking_detail(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);

        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'editor@example.test',
            'password' => 'wrong-password',
        ]);

        $response->assertUnauthorized()->assertJson(['message' => 'The email or password is not correct.']);
    }

    /** Public registration was removed — accounts come from `artisan user:create`. */
    public function test_there_is_no_registration_endpoint(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Intruder',
            'email' => 'intruder@example.test',
            'password' => 'password123',
            'password_confirmation' => 'password123',
        ]);

        $response->assertNotFound();
        $this->assertDatabaseMissing('users', ['email' => 'intruder@example.test']);
    }

    public function test_login_is_rate_limited_per_account_with_a_clear_wait(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);

        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'wrong-password'])->assertUnauthorized();
        }

        $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'secret-password'])
            ->assertStatus(429)
            ->assertHeader('Retry-After')
            ->assertJsonPath('message', fn (string $message) => str_starts_with($message, 'Too many sign-in attempts. Try again in '));
    }

    public function test_one_persons_failed_tries_do_not_lock_out_a_colleague(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);
        User::factory()->create(['email' => 'colleague@example.test', 'password' => Hash::make('other-password')]);

        foreach (range(1, 6) as $attempt) {
            $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'wrong-password']);
        }

        $this->postJson('/api/v1/auth/login', ['email' => 'colleague@example.test', 'password' => 'other-password'])->assertOk();
    }

    public function test_a_success_clears_the_failed_tries(): void
    {
        User::factory()->create(['email' => 'editor@example.test', 'password' => Hash::make('secret-password')]);

        foreach (range(1, 4) as $attempt) {
            $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'wrong-password']);
        }
        $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'secret-password'])->assertOk();

        foreach (range(1, 4) as $attempt) {
            $this->postJson('/api/v1/auth/login', ['email' => 'editor@example.test', 'password' => 'wrong-password'])->assertUnauthorized();
        }
    }

    public function test_the_email_is_tidied_before_it_is_used(): void
    {
        User::factory()->create(['email' => 'Editor@Example.test', 'password' => Hash::make('secret-password')]);

        $this->postJson('/api/v1/auth/login', ['email' => '  EDITOR@example.TEST ', 'password' => 'secret-password'])->assertOk();
    }

    public function test_odd_input_is_refused_before_it_is_used(): void
    {
        foreach ([
            ['email' => ['an', 'array'], 'password' => 'secret-password'],
            ['email' => 'not-an-email', 'password' => 'secret-password'],
            ['email' => str_repeat('a', 250).'@example.test', 'password' => 'secret-password'],
            ['email' => 'editor@example.test', 'password' => str_repeat('x', 1001)],
            ['email' => "editor@example.test' OR '1'='1", 'password' => 'secret-password'],
        ] as $input) {
            $this->postJson('/api/v1/auth/login', $input)->assertUnprocessable();
        }
    }

    public function test_an_unknown_email_gets_the_same_answer_as_a_wrong_password(): void
    {
        $this->postJson('/api/v1/auth/login', ['email' => 'nobody@example.test', 'password' => 'secret-password'])
            ->assertUnauthorized()->assertJson(['message' => 'The email or password is not correct.']);
    }

    public function test_me_requires_authentication(): void
    {
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();

        Sanctum::actingAs($this->editor());
        $this->getJson('/api/v1/auth/me')->assertOk();
    }

    public function test_is_super_admin_cannot_be_mass_assigned(): void
    {
        $user = User::create([
            'name' => 'Editor',
            'email' => 'editor@example.test',
            'password' => Hash::make('secret-password'),
            'is_super_admin' => true,
        ]);

        $this->assertArrayNotHasKey('is_super_admin', $user->getAttributes());
    }
}
