import type { APIRoute } from 'astro';
import { getPosts, getSite } from '../../lib/tuxcms';

const safe = (text: string | null | undefined) =>
  (text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const GET: APIRoute = async () => {
  const [site, posts] = await Promise.all([getSite(), getPosts()]);
  const home = site.url.replace(/\/+$/, '');

  const items = posts.slice(0, 30).map(
    (post) => `    <item>
      <title>${safe(post.title)}</title>
      <link>${safe(home + post.path)}</link>
      <guid>${safe(home + post.path)}</guid>
      <description>${safe(post.excerpt)}</description>${post.published_at ? `\n      <pubDate>${new Date(post.published_at).toUTCString()}</pubDate>` : ''}
    </item>`,
  );

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${safe(site.name)}</title>
    <link>${safe(home)}/blog/</link>
    <description>${safe(site.description || site.tagline || site.name)}</description>
    <language>${safe(site.locale)}</language>
${items.join('\n')}
  </channel>
</rss>
`,
    { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } },
  );
};
