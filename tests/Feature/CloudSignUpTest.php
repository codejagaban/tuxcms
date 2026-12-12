<?php

namespace Tests\Feature;

use App\Mail\ConfirmEmail;
use App\Mail\SiteInvitation;
use App\Models\ApiKey;
use App\Models\Post;
use App\Models\Setting;
use App\Models\Site;
use App\Models\SiteInvite;
use App\Models\User;
use App\Support\Access;
use App\Support\CurrentSite;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/** Signing up for TuxCMS Cloud, making and moving between sites, invitations, export and deletion. */
class CloudSignUpTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        config(['tuxcms.cloud' => true]);
        // What a test sets up goes on the first site; each request then chooses its own.
        app(CurrentSite::class)->set(Site::first());
    }

    public function test_none_of_it_exists_on_a_self_hosted_install(): void
    {
        config(['tuxcms.cloud' => false]);

        $this->postJson('/api/v1/auth/register', $this->signUp())->assertNotFound();
        $this->getJson('/api/v1/invites/anything')->assertNotFound();
    }

    public function test_the_sign_in_screen_is_told_whether_it_may_offer_sign_up(): void
    {
        $this->getJson('/api/v1/auth/options')->assertOk()->assertJsonPath('data.cloud', true);
        config(['tuxcms.cloud' => false]);
        $this->getJson('/api/v1/auth/options')->assertOk()->assertJsonPath('data.cloud', false);
    }

    public function test_a_new_account_confirms_its_email_before_making_a_site(): void
    {
        app(CurrentSite::class)->forget();
        $response = $this->postJson('/api/v1/auth/register', $this->signUp())->assertCreated()
            ->assertJsonPath('data.cloud', true)
            ->assertJsonPath('data.site', null)
            ->assertJsonPath('data.sites', [])
            ->assertJsonPath('data.email_verified_at', null);
        $user = User::where('email', 'ada@example.com')->firstOrFail();
        Mail::assertSent(ConfirmEmail::class, fn (ConfirmEmail $mail) => $mail->hasTo('ada@example.com'));

        $this->withToken($response->json('token'))->getJson('/api/v1/auth/me')->assertOk();
        $this->withToken($response->json('token'))->postJson('/api/v1/sites', ['name' => 'Ada Studio'])->assertForbidden();

        $this->get(ConfirmEmail::link($user))->assertRedirect();
        $this->assertNotNull($user->fresh()->email_verified_at);
    }

    public function test_a_tampered_confirmation_link_does_nothing(): void
    {
        $this->postJson('/api/v1/auth/register', $this->signUp())->assertCreated();
        $user = User::where('email', 'ada@example.com')->firstOrFail();

        $this->get(str_replace('signature=', 'signature=x', ConfirmEmail::link($user)))->assertForbidden();
        $this->assertNull($user->fresh()->email_verified_at);
    }

    public function test_making_a_site_makes_its_admin_name_and_key(): void
    {
        $user = User::factory()->create();
        $user->syncRoles([]);
        Sanctum::actingAs($user);

        $this->postJson('/api/v1/sites', ['name' => 'Ada Studio'])->assertCreated()
            ->assertJsonPath('data.site.name', 'Ada Studio')
            ->assertJsonPath('data.role', 'admin')
            ->assertJsonPath('data.sites.0.name', 'Ada Studio');

        $site = Site::where('name', 'Ada Studio')->firstOrFail();
        $this->assertSame($site->id, $user->fresh()->current_site_id);
        app(CurrentSite::class)->run($site, function () {
            $this->assertSame('Ada Studio', Setting::getString('site_name'));
            $this->assertNotNull(ApiKey::where('kind', ApiKey::PUBLIC)->first());
        });
    }

    public function test_moving_to_another_site_needs_a_place_on_it(): void
    {
        [$first, $second, $strangers] = [Site::first(), Site::create(['name' => 'Second']), Site::create(['name' => 'Strangers'])];
        $user = User::factory()->create();
        app(CurrentSite::class)->run($second, fn () => $user->assignRole('author'));
        Sanctum::actingAs($user);

        $this->putJson('/api/v1/auth/site', ['site_id' => $second->id])->assertOk()
            ->assertJsonPath('data.site.id', $second->id)->assertJsonPath('data.role', 'author')
            ->assertJsonCount(2, 'data.sites');
        $this->putJson('/api/v1/auth/site', ['site_id' => $strangers->id])->assertNotFound();
        $this->assertSame($second->id, $user->fresh()->current_site_id);
        $this->assertNotNull($first);
    }

    public function test_renaming_the_site_in_settings_renames_it_in_the_switcher(): void
    {
        Setting::set('site_name', 'Renamed');

        $this->assertSame('Renamed', Site::first()->name);
    }

    public function test_an_admin_invites_someone_who_signs_up_from_the_link(): void
    {
        $admin = User::factory()->create();
        Sanctum::actingAs($admin);

        $this->postJson('/api/v1/site/invites', ['email' => 'Grace@Example.com', 'role' => 'editor'])->assertCreated();
        $token = $this->sentToken('grace@example.com');
        $this->getJson('/api/v1/site/invites')->assertJsonPath('data.0.email', 'grace@example.com');

        $this->app['auth']->forgetGuards();
        app(CurrentSite::class)->forget();
        $this->getJson('/api/v1/invites/'.$token)->assertOk()
            ->assertJsonPath('data.role', 'editor')->assertJsonPath('data.has_account', false);
        $response = $this->postJson('/api/v1/auth/register', $this->signUp(['email' => 'grace@example.com', 'invite' => $token]))->assertCreated()
            ->assertJsonPath('data.role', 'editor')
            ->assertJsonPath('data.site.id', Site::first()->id);

        $this->assertNotNull(User::where('email', 'grace@example.com')->value('email_verified_at'));
        Mail::assertNotSent(ConfirmEmail::class);
        $this->assertSame(0, SiteInvite::count());
        $this->withToken($response->json('token'))->getJson('/api/v1/posts')->assertOk();
    }

    public function test_someone_with_an_account_accepts_an_invite_with_it_and_only_it(): void
    {
        $other = Site::create(['name' => 'Other']);
        $grace = User::factory()->create(['email' => 'grace@example.com']);
        $grace->syncRoles([]);
        [, $token] = app(CurrentSite::class)->run($other, fn () => SiteInvite::send('grace@example.com', 'author', null));

        Sanctum::actingAs(User::factory()->create(['email' => 'someone@example.com']));
        $this->postJson("/api/v1/invites/{$token}/accept")->assertForbidden();

        Sanctum::actingAs($grace);
        $this->postJson("/api/v1/invites/{$token}/accept")->assertOk()
            ->assertJsonPath('data.site.name', 'Other')->assertJsonPath('data.role', 'author');
        $this->postJson("/api/v1/invites/{$token}/accept")->assertNotFound();
    }

    public function test_people_are_invited_not_made_and_only_their_role_is_changed_from_a_site(): void
    {
        $admin = User::factory()->create();
        $member = User::factory()->role('author')->create();
        Sanctum::actingAs($admin);

        $this->postJson('/api/v1/users', ['name' => 'X', 'email' => 'x@example.com', 'password' => 'long-enough-1', 'role' => 'editor'])->assertForbidden();
        $this->postJson('/api/v1/site/invites', ['email' => $member->email, 'role' => 'editor'])->assertUnprocessable();
        $this->putJson('/api/v1/users/'.$member->id, ['password' => 'a-new-password-1'])->assertUnprocessable();
        $this->putJson('/api/v1/users/'.$member->id, ['role' => 'editor'])->assertOk();
    }

    public function test_an_invite_can_be_withdrawn_only_from_its_own_site(): void
    {
        $other = Site::create(['name' => 'Other']);
        [$theirs] = app(CurrentSite::class)->run($other, fn () => SiteInvite::send('x@example.com', 'viewer', null));
        Sanctum::actingAs(User::factory()->create());

        $this->deleteJson('/api/v1/site/invites/'.$theirs->id)->assertNotFound();
    }

    public function test_an_admin_exports_and_then_deletes_the_site(): void
    {
        $other = Site::create(['name' => 'Other']);
        $keep = app(CurrentSite::class)->run($other, fn () => Post::create(['title' => 'Elsewhere', 'status' => 'draft']));
        $site = Site::first();
        $admin = User::factory()->create();
        $alsoElsewhere = User::factory()->role('editor')->create();
        app(CurrentSite::class)->run($other, fn () => $alsoElsewhere->assignRole('editor'));
        app(CurrentSite::class)->run($site, fn () => Post::create(['title' => 'Mine', 'status' => 'draft'])->syncTagsWithType(['Design'], Post::TAG_TYPE));
        Sanctum::actingAs($admin);

        $export = $this->get('/api/v1/site/export')->assertOk()->streamedContent();
        $this->assertSame('Mine', json_decode($export, true)['tables']['posts'][0]['title']);
        $this->assertStringNotContainsString('tux_pub_', $export);

        $this->deleteJson('/api/v1/site', ['name' => 'Wrong'])->assertUnprocessable();
        $this->deleteJson('/api/v1/site', ['name' => $site->name])->assertOk()->assertJsonPath('data.site', null);

        $this->assertNull(Site::find($site->id));
        $this->assertSame(0, Post::withoutGlobalScopes()->where('site_id', $site->id)->count());
        $this->assertNotNull($keep->fresh());
        $this->assertNotNull($admin->fresh());
        $this->assertSame([$other->id], $alsoElsewhere->fresh()->siteIds()->all());
    }

    public function test_only_an_admin_deletes_a_site(): void
    {
        Sanctum::actingAs(User::factory()->role('editor')->create());

        $this->deleteJson('/api/v1/site', ['name' => Site::first()->name])->assertForbidden();
        $this->get('/api/v1/site/export')->assertForbidden();
    }

    public function test_publishing_and_the_sites_own_mailbox_are_not_in_the_cloud(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->getJson('/api/v1/site/status')->assertNotFound();
        $this->getJson('/api/v1/mail-settings')->assertNotFound();
    }

    public function test_the_command_line_needs_the_site_in_the_cloud(): void
    {
        $site = Site::create(['name' => 'Other']);

        $this->artisan('user:create', ['--name' => 'Pat', '--email' => 'pat@example.com', '--role' => 'editor'])
            ->expectsQuestion('Password (min 8 characters)', 'long-enough-1')->assertFailed();
        $this->artisan('user:create', ['--name' => 'Pat', '--email' => 'pat@example.com', '--role' => 'editor', '--site' => $site->id])
            ->expectsQuestion('Password (min 8 characters)', 'long-enough-1')->assertSuccessful();

        $pat = User::where('email', 'pat@example.com')->firstOrFail();
        $this->assertSame([$site->id], $pat->siteIds()->all());
        $this->assertSame('admin', app(CurrentSite::class)->run($site, fn () => Access::roleOf($pat)), 'The first account on an install is an admin.');
    }

    private function signUp(array $overrides = []): array
    {
        return array_merge(['name' => 'Ada', 'email' => 'ada@example.com', 'password' => 'long-enough-1'], $overrides);
    }

    private function sentToken(string $email): string
    {
        $token = null;
        Mail::assertSent(SiteInvitation::class, function (SiteInvitation $mail) use ($email, &$token) {
            $token = $mail->token;

            return $mail->hasTo($email);
        });

        return $token;
    }
}
