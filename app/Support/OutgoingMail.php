<?php

namespace App\Support;

use App\Models\MailSetting;
use Illuminate\Support\Facades\Schema;
use Throwable;

/**
 * How this site sends email. A mailbox saved in the dashboard wins; without
 * one the site keeps whatever its .env says, which on a new site is "log",
 * meaning nothing is actually sent.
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
        $mailbox = self::mailbox();

        if (! $mailbox) {
            return;
        }

        config([
            'mail.mailers.'.self::MAILER => [
                'transport' => 'smtp',
                // STARTTLS is upgraded to on its own and required by Symfony
                // once the server offers it, which mail services always do.
                'scheme' => $mailbox->security === 'ssl' ? 'smtps' : 'smtp',
                'host' => $mailbox->host,
                'port' => $mailbox->port,
                'username' => $mailbox->username,
                'password' => $mailbox->password,
                'timeout' => 15,
            ],
            'mail.default' => self::MAILER,
            // Mail services only send as the mailbox that logs in.
            'tuxcms.mail_from' => $mailbox->sender(),
        ]);
    }

    /** The saved mailbox, or null when there is none or it cannot be read. */
    public static function mailbox(): ?MailSetting
    {
        // In TuxCMS Cloud every site sends through TuxCMS's own mailer, set in
        // .env. A worker sends for many sites, so one site's mailbox can't win.
        if (CurrentSite::cloud()) {
            return null;
        }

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
