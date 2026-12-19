import type { APIRoute } from 'astro';
import { pathOf } from '../lib/head';
import { getJobs, getPageList, getPosts, getSite, getTags } from '../lib/tuxcms';

// Every address the site has, for search engines. A site marked "hide from
// search engines" lists nothing.
export const GET: APIRoute = async () => {
  const [site, pages, posts, tags, jobs] = await Promise.all([getSite(), getPageList(), getPosts(), getTags(), getJobs()]);
  const home = site.url.replace(/\/+$/, '');

  const urls: { path: string; changed?: string | null }[] = site.noindex
    ? []
    : [
        ...pages.map((page) => ({ path: pathOf(page), changed: page.updated_at })),
        ...(posts.length ? [{ path: '/blog/', changed: posts[0].updated_at }] : []),
        ...posts.map((post) => ({ path: post.path, changed: post.updated_at })),
        ...tags.map((tag) => ({ path: `/blog/tag/${tag.slug}/` })),
        ...(jobs.length ? [{ path: '/careers/' }] : []),
        ...jobs.map((job) => ({ path: job.path, changed: job.published_at })),
      ];

  const body = urls
    .map(({ path, changed }) => `  <url><loc>${home}${path}</loc>${changed ? `<lastmod>${changed.slice(0, 10)}</lastmod>` : ''}</url>`)
    .join('\n');

  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
