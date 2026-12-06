<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * Where a plain HTML form goes once the site has taken it. The site's forms
 * may post without JavaScript, and then want a page back, not JSON.
 */
class FormReply
{
    /**
     * The form's own `redirect` path, else the page it was sent from, marked
     * as sent. Only ever this site, so a form cannot be used to send people
     * elsewhere. `sent=0` says it did not go.
     */
    public static function backTo(Request $request, ?string $redirect, int $sent = 1): string
    {
        if ($sent && $redirect && preg_match('#^/(?![/\\\\])#', $redirect)) {
            return $redirect;
        }

        $page = parse_url((string) $request->headers->get('referer')) ?: [];
        if (($page['host'] ?? null) !== $request->getHost()) {
            return '/?sent='.$sent;
        }

        parse_str($page['query'] ?? '', $query);

        return ($page['path'] ?? '/').'?'.http_build_query(['sent' => $sent] + $query)
            .(isset($page['fragment']) ? '#'.$page['fragment'] : '');
    }
}
