/**
 * The cache in front of the TuxCMS Cloud API.
 *
 * Customers' websites read published content with a public API key. This
 * Worker keeps those answers at Cloudflare's edge, so most reads never reach
 * the app. Each answer is kept under its site's cache version, which the app
 * writes to KV whenever the site changes: a new version, and every kept answer
 * of that site is retired at once. Nothing changing, an answer is kept for
 * CACHE_SECONDS.
 *
 * Everything else passes straight through: writes, forms, drafts (the preview
 * key), the dashboard, and any request without an API key.
 */

export interface Env {
  VERSIONS: KVNamespace;
  CACHE_SECONDS?: string;
}

/** Published content, read with an API key. Drafts are never kept. */
const KEPT = [
  /^\/(api\/)?v1\/public\/(?!preview(\/|$))/,
  /^\/(api\/)?v1\/pages(\/|$)/,
  /^\/(api\/)?v1\/search$/,
];

/** The app names the site an answer belongs to in this header. */
const SITE_HEADER = 'X-TuxCMS-Site';

/** Says what the Worker did: HIT, MISS or PASS. */
export const CACHE_HEADER = 'X-TuxCMS-Cache';

/** Headers that belong to one request, never to a kept answer. */
const NOT_KEPT = [
  'Set-Cookie',
  'Retry-After',
  'X-RateLimit-Limit',
  'X-RateLimit-Remaining',
  'X-Site-RateLimit-Limit',
  'X-Site-RateLimit-Remaining',
];

/** The browser caching the app asked for, kept beside the answer. */
const ORIGIN_CACHE_CONTROL = 'X-TuxCMS-Cache-Control';

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const key = apiKey(request);

    if (request.method !== 'GET' || !key || request.headers.has('Cookie') || !KEPT.some((path) => path.test(url.pathname))) {
      return label(await fetch(request), 'PASS');
    }

    const seconds = Math.max(1, Number(env.CACHE_SECONDS ?? 300) || 300);
    const cache = caches.default;
    const keyHash = await sha256(key);
    const siteOfKey = new Request(`${url.origin}/__tuxcms/keys/${keyHash}`);

    // Which site the key belongs to, learnt from an earlier answer.
    const site = await (await cache.match(siteOfKey))?.text();
    const version = site ? ((await env.VERSIONS.get(`site:${site}`)) ?? '0') : null;
    const answerKey = site
      ? new Request(`${url.origin}/__tuxcms/sites/${site}/${version}/${keyHash}${url.pathname}${url.search}`)
      : null;

    if (answerKey) {
      const kept = await cache.match(answerKey);
      if (kept) {
        return serve(kept, request, 'HIT');
      }
    }

    // Ask the app. Without the caller's ETag, so the answer is whole and can be kept.
    const ask = new Request(request);
    ask.headers.delete('If-None-Match');
    const answer = await fetch(ask);
    const answerSite = answer.headers.get(SITE_HEADER);

    if (answer.status !== 200 || !answerSite || answer.headers.has('Set-Cookie') || /no-store/i.test(answer.headers.get('Cache-Control') ?? '')) {
      return label(answer, 'PASS');
    }

    const body = await answer.arrayBuffer();
    const headers = new Headers(answer.headers);
    NOT_KEPT.forEach((name) => headers.delete(name));
    headers.delete(SITE_HEADER);
    headers.set(ORIGIN_CACHE_CONTROL, answer.headers.get('Cache-Control') ?? 'private, max-age=60');
    headers.set('Cache-Control', `public, max-age=${seconds}`);

    ctx.waitUntil(cache.put(siteOfKey, new Response(answerSite, { headers: { 'Cache-Control': `public, max-age=${seconds}` } })));

    // Kept only when the version was read before the app was asked: read
    // after, a change in between would file an old answer under the new version.
    if (answerKey && answerSite === site) {
      ctx.waitUntil(cache.put(answerKey, new Response(body, { status: 200, headers })));
    }

    return serve(new Response(body, { status: 200, headers }), request, 'MISS');
  },
} satisfies ExportedHandler<Env>;

/** A public API key from "Authorization: Bearer tux_...". */
function apiKey(request: Request): string | null {
  const match = /^Bearer\s+(tux_\S+)$/i.exec(request.headers.get('Authorization') ?? '');
  return match ? match[1] : null;
}

/** Hands a kept or fresh answer to the caller, as the app would have. */
function serve(kept: Response, request: Request, how: string): Response {
  const headers = new Headers(kept.headers);
  headers.set('Cache-Control', headers.get(ORIGIN_CACHE_CONTROL) ?? 'private, max-age=60');
  headers.delete(ORIGIN_CACHE_CONTROL);
  headers.set(CACHE_HEADER, how);

  const etag = headers.get('ETag');
  const asked = request.headers.get('If-None-Match');
  if (etag && asked && asked.split(',').some((tag) => tag.trim() === etag)) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(kept.body, { status: kept.status, headers });
}

function label(response: Response, how: string): Response {
  const labelled = new Response(response.body, response);
  labelled.headers.delete(SITE_HEADER);
  labelled.headers.set(CACHE_HEADER, how);
  return labelled;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
