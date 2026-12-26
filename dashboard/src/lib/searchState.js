// How a page stands in search, as the Search screen's page list shows it.

// The marker colours, leaned toward the ink so a thin mark stays clear on
// white paper as well as on black.
const GOOD = 'color-mix(in oklab, var(--color-success) 78%, var(--color-ink))';
const PARTLY = 'color-mix(in oklab, var(--color-amber) 72%, var(--color-ink))';

export const pathOf = (page) => (page.is_homepage ? '/' : page.path || `/${page.slug}`);

/** What is written for a page's search result, and whether it is in search at all. */
export const searchStateOf = (page) => {
  const seo = page.seo || {};
  // A blank title or description comes back filled from the page itself, so
  // go by what the server says was written.
  const title = Boolean(seo.written?.title);
  const description = Boolean(seo.written?.description);
  const hidden = /noindex/i.test(seo.robots || '');

  if (hidden) return { title, description, hidden, tone: 'var(--color-muted)', label: 'Hidden from search', short: 'hidden from search' };
  if (title && description) return { title, description, hidden, complete: true, tone: GOOD, label: 'Search title and description written', short: 'written' };
  if (title) return { title, description, hidden, tone: PARTLY, label: 'No search description written, so the page summary is used', short: 'part written' };
  if (description) return { title, description, hidden, tone: PARTLY, label: 'No search title written, so the page title is used', short: 'part written' };
  return { title, description, hidden, tone: 'var(--color-muted)', label: 'No search details written, so the page title and summary are used', short: 'not written' };
};

/** A page needs attention when it is public, in search, and missing a part. */
export const needsSearchDetails = (page) => {
  const state = searchStateOf(page);
  return page.status === 'published' && !state.hidden && !state.complete;
};
