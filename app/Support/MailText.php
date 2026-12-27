<?php

namespace App\Support;

use Illuminate\Support\Carbon;

/** How an answer from a form reads in an email. */
class MailText
{
    /** "preferred_date" is shown as "Preferred date". */
    public static function label(string $key): string
    {
        return ucfirst(str_replace('_', ' ', $key));
    }

    /** A list on one line, a date in words, and anything else as it was sent. */
    public static function value(mixed $value): string
    {
        if (is_array($value)) {
            return implode(', ', array_map(self::value(...), $value));
        }

        $value = (string) $value;

        // What a browser's date field sends. 2026-02-31 is not a date; leave it.
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $part) && checkdate((int) $part[2], (int) $part[3], (int) $part[1])) {
            return Carbon::createFromDate((int) $part[1], (int) $part[2], (int) $part[3])->format('l j F Y');
        }

        return $value;
    }

    /** Taps through to a call; null when there are too few digits to ring. */
    public static function phoneLink(string $phone): ?string
    {
        // "+44 (0)1432 ..." is dialled without the bracketed nought.
        $number = preg_replace('/(?!^\+)\D/', '', str_replace('(0)', '', trim($phone)));

        return strlen(ltrim($number, '+')) >= 6 ? 'tel:'.$number : null;
    }

    public static function replyLink(string $email, string $subject): string
    {
        return 'mailto:'.$email.'?subject='.rawurlencode('Re: '.$subject);
    }
}
