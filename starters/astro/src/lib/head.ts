import type { Head, Job, Page, Post, Site } from './types';

const clean = (url: string) => url.replace(/\/+$/, '');

/** A day as the site's readers write it, such as 5 December 2026. */
export function day(iso: string | null | undefined, locale = 'en'): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(locale.replace('_', '-'), { day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return new Date(iso).toDateString();
  }
}

/** The path a page is served at, always ending in a slash. */
export const pathOf = (page: { full_path: string; is_homepage: boolean }) => (page.is_homepage ? '/' : `${clean(page.full_path)}/`);

export function pageHead(page: Page, site: Site): Head {
  const seo = page.seo;
  const organisation = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: site.name,
    url: clean(site.url) + '/',
    logo: site.logo?.url,
    email: site.contact.email ?? undefined,
    telephone: site.contact.phone ?? undefined,
    address: site.contact.address ?? undefined,
    sameAs: Array.isArray(site.social) ? site.social.map((link) => link.url) : Object.values(site.social ?? {}),
  };

  return {
    title: seo?.meta_title || (page.is_homepage ? site.name : page.title),
    description: seo?.meta_description || page.excerpt,
    path: pathOf(page),
    canonical: seo?.canonical_url,
    robots: seo?.robots,
    image: seo?.og_image || seo?.twitter_image || page.featured_image,
    type: seo?.og_type,
    ogTitle: seo?.og_title,
    ogDescription: seo?.og_description,
    twitterCard: seo?.twitter_card,
    schema: [page.is_homepage ? organisation : null, seo?.schema_markup],
    extra: seo?.custom_head,
  };
}

export function postHead(post: Post, site: Site): Head {
  return {
    title: post.seo.title,
    description: post.seo.description,
    path: post.path,
    image: post.cover?.url,
    type: 'article',
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.seo.description,
        image: post.cover?.url,
        datePublished: post.published_at,
        dateModified: post.updated_at ?? post.published_at,
        author: post.author ? { '@type': 'Person', name: post.author.name } : undefined,
        publisher: { '@type': 'Organization', name: site.name },
        mainEntityOfPage: clean(site.url) + post.path,
      },
    ],
  };
}

export function jobHead(job: Job, site: Site): Head {
  return {
    title: job.title,
    description: job.summary,
    path: job.path,
    schema: [
      {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: job.title,
        description: [job.summary, job.description].filter(Boolean).join(' '),
        datePosted: job.published_at,
        validThrough: job.closes_at ?? undefined,
        employmentType: job.employment_type?.replace(/-/g, '_').toUpperCase(),
        hiringOrganization: { '@type': 'Organization', name: site.name, sameAs: clean(site.url) + '/' },
        jobLocation: job.location ? { '@type': 'Place', address: job.location } : undefined,
      },
    ],
  };
}
