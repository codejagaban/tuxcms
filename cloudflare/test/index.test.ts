import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { CACHE_HEADER } from '../src/index';

const API = 'https://api.tuxcms.com';
// Cloudflare's cache outlives a test, so each test reads with its own key.
let KEY = '';
let keys = 0;

let origin: ReturnType<typeof vi.spyOn>;
let served = 0;

/** The app: answers published posts for site 7, numbering each answer. */
function app(request: Request): Response {
  served++;
  const path = new URL(request.url).pathname;

  if (!request.headers.get('Authorization')) {
    return Response.json({ message: 'An API key is needed.' }, { status: 401 });
  }
  if (path.includes('/preview/')) {
    return Response.json({ draft: served }, { headers: { 'Cache-Control': 'no-store, private', 'X-TuxCMS-Site': '7' } });
  }

  return Response.json({ answer: served }, {
    headers: {
      'Cache-Control': 'max-age=60, private',
      ETag: '"v1"',
      'X-TuxCMS-Site': '7',
      'X-Site-RateLimit-Remaining': '599',
    },
  });
}

async function read(path: string, init: RequestInit = {}): Promise<Response> {
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`${API}${path}`, { headers: { Authorization: `Bearer ${KEY}` }, ...init }),
    env as never,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return response;
}

beforeEach(async () => {
  served = 0;
  KEY = `tux_public_${++keys}_${Date.now()}`;
  await env.VERSIONS.put('site:7', `start-${KEY}`);
  origin = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => app(input as Request));
});

afterEach(() => origin.mockRestore());

describe('the edge cache', () => {
  it('keeps a public answer once it knows whose it is', async () => {
    expect((await read('/v1/public/posts')).headers.get(CACHE_HEADER)).toBe('MISS');
    expect((await read('/v1/public/posts')).headers.get(CACHE_HEADER)).toBe('MISS');

    const third = await read('/v1/public/posts');
    expect(third.headers.get(CACHE_HEADER)).toBe('HIT');
    expect(await third.json()).toEqual({ answer: 2 });
    expect(served).toBe(2);
  });

  it('hands back the app\'s own caching and drops per-request headers', async () => {
    await read('/v1/public/posts');
    await read('/v1/public/posts');
    const hit = await read('/v1/public/posts');

    expect(hit.headers.get('Cache-Control')).toBe('max-age=60, private');
    expect(hit.headers.get('X-Site-RateLimit-Remaining')).toBeNull();
    expect(hit.headers.get('X-TuxCMS-Site')).toBeNull();
    expect(hit.headers.get('X-TuxCMS-Cache-Control')).toBeNull();
  });

  it('retires a site\'s answers when the app writes a new version', async () => {
    await read('/v1/public/posts');
    await read('/v1/public/posts');
    expect((await read('/v1/public/posts')).headers.get(CACHE_HEADER)).toBe('HIT');

    await env.VERSIONS.put('site:7', '2');

    const after = await read('/v1/public/posts');
    expect(after.headers.get(CACHE_HEADER)).toBe('MISS');
    expect(await after.json()).toEqual({ answer: 3 });
    expect((await read('/v1/public/posts')).headers.get(CACHE_HEADER)).toBe('HIT');
  });

  it('keeps each address and query apart', async () => {
    await read('/v1/public/posts?page=1');
    await read('/v1/public/posts?page=1');

    expect((await read('/v1/public/posts?page=2')).headers.get(CACHE_HEADER)).toBe('MISS');
    expect((await read('/v1/public/posts/hello')).headers.get(CACHE_HEADER)).toBe('MISS');
    expect((await read('/v1/public/posts?page=1')).headers.get(CACHE_HEADER)).toBe('HIT');
  });

  it('answers "not modified" from the cache when the caller has it', async () => {
    await read('/v1/public/posts');
    await read('/v1/public/posts');

    const again = await read('/v1/public/posts', { headers: { Authorization: `Bearer ${KEY}`, 'If-None-Match': '"v1"' } });
    expect(again.status).toBe(304);
    expect(again.headers.get(CACHE_HEADER)).toBe('HIT');
  });

  it('never keeps drafts, writes, failures, cookies or keyless reads', async () => {
    for (let i = 0; i < 3; i++) {
      expect((await read('/v1/public/preview/pages')).headers.get(CACHE_HEADER)).toBe('PASS');
      expect((await read('/v1/enquiries', { method: 'POST', body: '{}' })).headers.get(CACHE_HEADER)).toBe('PASS');
      expect((await read('/v1/public/posts', { headers: {} })).headers.get(CACHE_HEADER)).toBe('PASS');
      expect((await read('/v1/public/posts', { headers: { Authorization: `Bearer ${KEY}`, Cookie: 'session=1' } })).headers.get(CACHE_HEADER)).toBe('PASS');
      expect((await read('/v1/sites')).headers.get(CACHE_HEADER)).toBe('PASS');
    }

    expect(served).toBe(15);
  });

  it('reads pages and search too, on either address form', async () => {
    await read('/api/v1/pages/about');
    await read('/api/v1/pages/about');
    expect((await read('/api/v1/pages/about')).headers.get(CACHE_HEADER)).toBe('HIT');

    await read('/v1/search?q=tux');
    await read('/v1/search?q=tux');
    expect((await read('/v1/search?q=tux')).headers.get(CACHE_HEADER)).toBe('HIT');
  });
});
