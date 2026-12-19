import type { APIRoute } from 'astro';
import { TUXCMS_PREVIEW_KEY } from 'astro:env/server';
import { api } from '../../lib/tuxcms';

// "Preview on site" in the TuxCMS editor opens this route. It checks the
// token with TuxCMS, keeps it in a cookie for the hour it lasts, and sends
// the editor to the draft. Anyone can open this address, so nothing is
// shown without that check.
export const prerender = false;

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  if (!TUXCMS_PREVIEW_KEY) return new Response('Preview is not set up on this site.', { status: 404 });

  const token = url.searchParams.get('token') ?? '';
  const res = await fetch(api(`/public/preview/verify?token=${encodeURIComponent(token)}`), {
    headers: { Authorization: `Bearer ${TUXCMS_PREVIEW_KEY}`, Accept: 'application/json' },
  });
  if (!res.ok) return new Response('This preview link is not valid or has run out. Open it again from the editor.', { status: 403 });

  // The path comes from TuxCMS, not from the address, so this route cannot
  // be used to send people elsewhere.
  const { data } = (await res.json()) as { data: { path: string } };
  cookies.set('tux_preview', token, { path: '/', httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax', maxAge: 3600 });
  return redirect(`/preview${data.path.startsWith('/') ? data.path : `/${data.path}`}`, 307);
};
