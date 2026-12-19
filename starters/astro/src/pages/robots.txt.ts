import type { APIRoute } from 'astro';
import { getSite } from '../lib/tuxcms';

export const GET: APIRoute = async () => {
  const site = await getSite();
  const home = site.url.replace(/\/+$/, '');
  const rules = site.noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /preview/\n\nSitemap: ${home}/sitemap.xml\n`;
  return new Response(rules, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
