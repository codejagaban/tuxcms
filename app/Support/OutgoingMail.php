<?php

namespace App\Support;

use App\Models\MailSetting;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * How this site sends email. A mailbox saved in the dashboard wins; without
 * one the site keeps whatever its .env says, which on a new site is "log",
 * meaning nothing is actually sent.
 *
 * In TuxCMS Cloud one app sends for many sites, so the default mailer stays
 * TuxCMS's own (sign-up and invitation emails use it) and a site's mailbox
 * is only used for that site's own emails, through mailer().
 */
class OutgoingMail
{
    /** The mailer a saved mailbox is used through. */
    public const MAILER = 'site';

    /** Mailers that keep mail on the server instead of sending it. */
    private const NOT_SENDING = ['log', 'array'];

    /**
     * Point the mailer at the saved mailbox, if there is one. Runs when the
     * mailer is first needed, so a page view never touches the database for it.
     */
    public static function apply(): void
    {
        // One site's mailbox must not become the mailer every site sends with.
        if (CurrentSite::cloud()) {
            return;
        }

        $mailbox = self::mailbox();

        if (! $mailbox) {
            return;
        }

        config([
            'mail.mailers.'.self::MAILER => self::transport($mailbox),
            'mail.default' => self::MAILER,
            // Mail services only send as the mailbox that logs in.
            'tuxcms.mail_from' => $mailbox->sender(),
        ]);
    }

    /**
     * The mailer this site's own emails (form messages, the test email) go
     * through. On a self-hosted install that is the default one. In the cloud
     * it is the site's mailbox when it has one, else TuxCMS's.
     */
    public static function mailer(): mixed
    {
        $mailbox = CurrentSite::cloud() ? self::mailbox() : null;

        if (! $mailbox) {
            return Mail::mailer();
        }

        $name = self::MAILER.'-'.$mailbox->site_id;
        config(['mail.mailers.'.$name => self::transport($mailbox)]);
        // Built afresh, so a changed password is used straight away.
        Mail::purge($name);

        return Mail::mailer($name);
    }

    /** The address a cloud site's own mailbox sends as, when it has one. */
    public static function sender(): ?string
    {
        return CurrentSite::cloud() ? self::mailbox()?->sender() : null;
    }

    /** @return array<string, mixed> */
    private static function transport(MailSetting $mailbox): array
    {
        return [
            'transport' => 'smtp',
            // STARTTLS is upgraded to on its own and required by Symfony
            // once the server offers it, which mail services always do.
            'scheme' => $mailbox->security === 'ssl' ? 'smtps' : 'smtp',
            'host' => $mailbox->host,
            'port' => $mailbox->port,
            'username' => $mailbox->username,
            'password' => $mailbox->password,
            'timeout' => 15,
        ];
    }

    /** The saved mailbox, or null when there is none or it cannot be read. */
    public static function mailbox(): ?MailSetting
    {
        try {
            if (! Schema::hasTable('mail_settings')) {
                return null;
            }

            $mailbox = MailSetting::current();

            // A password encrypted under an app key that has since changed
            // cannot be read; treat the mailbox as not set up.
            return $mailbox && $mailbox->password !== null && $mailbox->password !== '' ? $mailbox : null;
        } catch (Throwable) {
            return null;
        }
    }

    /** Whether this site actually sends email, through either route. */
    public static function sends(): bool
    {
        return self::mailbox() !== null || ! in_array(config('mail.default'), self::NOT_SENDING, true);
    }
}
