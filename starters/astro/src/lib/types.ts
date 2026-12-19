// The shapes TuxCMS answers with. See https://docs.tuxcms.com for every field.

export interface Image {
  url: string;
  alt: string | null;
  sizes: { url: string; width: number }[];
}

export interface MenuItem {
  label: string;
  url: string;
  children: MenuItem[];
}

export interface Site {
  name: string;
  tagline: string | null;
  description: string | null;
  url: string;
  locale: string;
  logo: Image | null;
  share_image: Image | null;
  navigation: MenuItem[];
  contact: {
    email: string | null;
    phone: string | null;
    address: string | null;
    whatsapp_url: string | null;
    company_number: string | null;
  };
  social: Record<string, string> | { label?: string; name?: string; url: string }[];
  footer: { intro: string | null; support_email: string | null };
  legal: { label: string; url: string }[] | Record<string, string>;
  noindex: boolean;
}

export interface Seo {
  meta_title: string | null;
  meta_description: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  og_type: string | null;
  twitter_card: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  twitter_image: string | null;
  canonical_url: string | null;
  robots: string | null;
  schema_markup: unknown;
  custom_head: string | null;
}

export interface Section {
  id: number;
  key: string | null;
  type: string;
  title: string | null;
  content: string | null;
  data: Record<string, any> | null;
  order: number;
}

export interface PageNode {
  id: number;
  title: string;
  slug: string;
  full_path: string;
  is_homepage: boolean;
  updated_at: string | null;
  children?: PageNode[];
}

export interface Page extends PageNode {
  content: string | null;
  excerpt: string | null;
  template: string | null;
  sections: Section[];
  seo: Seo | null;
  featured_image: string | null;
}

export interface Tag {
  name: string;
  slug: string;
  posts_count?: number;
}

export interface Post {
  slug: string;
  title: string;
  excerpt: string | null;
  body?: string;
  cover: Image | null;
  tags: Tag[];
  author: { id: number; name: string } | null;
  reading_minutes: number;
  path: string;
  url: string;
  seo: { title: string; description: string };
  published_at: string | null;
  updated_at: string | null;
  status?: string;
}

export interface Job {
  slug: string;
  title: string;
  location: string | null;
  job_type: string | null;
  hours: string | null;
  salary: string | null;
  employment_type: string | null;
  summary: string | null;
  description?: string | null;
  responsibilities?: string[];
  essential?: string[];
  desirable?: string[];
  benefits?: string[];
  path: string;
  url: string;
  published_at: string | null;
  closes_at: string | null;
}

/** What the page's <head> needs, whatever kind of page it is. */
export interface Head {
  title: string;
  description?: string | null;
  path: string;
  canonical?: string | null;
  robots?: string | null;
  image?: string | null;
  type?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  twitterCard?: string | null;
  schema?: unknown[];
  extra?: string | null;
}
