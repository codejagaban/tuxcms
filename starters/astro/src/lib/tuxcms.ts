import { TUXCMS_KEY, TUXCMS_URL } from 'astro:env/server';
import type { Image, Job, Page, PageNode, Post, Site, Tag } from './types';

const root = TUXCMS_URL.replace(/\/+$/, '');

/** The address of an API route, such as `/public/site`. */
export const api = (path: string) => `${root}/api/v1${path}`;

export class TuxError extends Error {
  constructor(
    public status: number,
    path: string,
  ) {
    super(`TuxCMS answered ${status} for ${path}`);
  }
}

/**
 * One read from TuxCMS. It throws on any error, so a broken request stops
 * the build instead of publishing an empty page. When TuxCMS says "slow
 * down" (429) it waits as long as it is told to and asks again.
 */
export async function tux<T = any>(path: string, key: string = TUXCMS_KEY): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(api(path), {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
    });
    if (res.status === 429 && attempt < 5) {
      const wait = Math.min(Number(res.headers.get('Retry-After')) || 5, 60);
      await new Promise((done) => setTimeout(done, wait * 1000));
      continue;
    }
    if (!res.ok) throw new TuxError(res.status, path);
    return (await res.json()) as T;
  }
}

// A build asks for the same things from many pages. Each answer is asked
// for once and shared.
const kept = new Map<string, Promise<any>>();
function once<T>(name: string, read: () => Promise<T>): Promise<T> {
  if (!kept.has(name)) {
    const promise = read();
    promise.catch(() => kept.delete(name));
    kept.set(name, promise);
  }
  return kept.get(name)!;
}

async function every<T>(path: string): Promise<T[]> {
  const all: T[] = [];
  const join = path.includes('?') ? '&' : '?';
  for (let page = 1, last = 1; page <= last; page++) {
    const { data, meta } = await tux<{ data: T[]; meta?: { last_page: number } }>(`${path}${join}per_page=50&page=${page}`);
    all.push(...data);
    last = meta?.last_page ?? 1;
  }
  return all;
}

/** Name, menu, contact details and links: what every page shows. */
export const getSite = () => once('site', async () => (await tux<{ data: Site }>('/public/site')).data);

/** Every published page, parents before their children. */
export const getPageList = () =>
  once('pages', async () => {
    const { data } = await tux<{ data: PageNode[] }>('/pages/tree');
    const flat = (pages: PageNode[]): PageNode[] => pages.flatMap((page) => [page, ...flat(page.children ?? [])]);
    return flat(data);
  });

/** One page with its visible sections and its SEO settings. */
export const getPage = (path: string) =>
  once(`page:${path}`, async () => (await tux<{ data: Page }>(`/pages/resolve?path=${encodeURIComponent(path)}`)).data);

/** Every published post, newest first, without bodies. */
export const getPosts = () => once('posts', () => every<Post>('/public/posts'));

/** One post with its body. */
export const getPost = (slug: string) =>
  once(`post:${slug}`, async () => (await tux<{ data: Post }>(`/public/posts/${encodeURIComponent(slug)}`)).data);

export const getTags = () => once('tags', async () => (await tux<{ data: Tag[] }>('/public/post-tags')).data);

/** Every open vacancy. */
export const getJobs = () => once('jobs', () => every<Job>('/public/jobs'));

export const getJob = (slug: string) =>
  once(`job:${slug}`, async () => (await tux<{ data: Job }>(`/public/jobs/${encodeURIComponent(slug)}`)).data);

/** A full address for something TuxCMS names by path, such as /storage/2/room.jpg. */
export function absolute(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:)?\/\//.test(url) || url.startsWith('data:')) return url;
  return root + (url.startsWith('/') ? url : `/${url}`);
}

/**
 * The image object for a picture a section names only by address. Uploads
 * come back with their smaller copies; anything else is shown as it is.
 */
export function getImage(url: string | null | undefined, alt?: string | null): Promise<Image | null> {
  const full = absolute(url);
  if (!full || !url) return Promise.resolve(null);
  return once(`image:${url}`, async () => {
    const plain: Image = { url: full, alt: alt ?? null, sizes: [] };
    if (!url.includes('/storage/')) return plain;
    try {
      const { data } = await tux<{ data: { image?: Image } & Image }>(`/public/media?url=${encodeURIComponent(url)}`);
      const found = data.image ?? data;
      return { url: found.url ?? full, alt: alt ?? found.alt ?? null, sizes: found.sizes ?? [] };
    } catch {
      return plain;
    }
  }).then((image) => (image ? { ...image, alt: alt ?? image.alt } : image));
}

/** Post bodies name uploads by path. This points them at TuxCMS. */
export function withFullAddresses(html: string | null | undefined): string {
  return (html ?? '').replace(/\b(src|href|poster)="(\/(?:storage|themes)\/[^"]*)"/g, (_, attr, path) => `${attr}="${root}${path}"`);
}
