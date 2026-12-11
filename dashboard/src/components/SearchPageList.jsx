import { useMemo, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { IconHome, SearchListing } from '../lib/icons';
import { pathOf, searchStateOf } from '../lib/searchState';

/**
 * The pages in the order the site nests them. The list does not say which
 * page is under which, so a page's parent is the one whose address its own
 * address continues.
 */
const nested = (pages) => {
  const byPath = new Map(pages.map((page) => [pathOf(page), page]));
  const children = new Map();
  const roots = [];

  pages.forEach((page) => {
    const parts = pathOf(page).split('/').filter(Boolean);
    let parent = null;
    for (let cut = parts.length - 1; cut > 0 && !parent; cut -= 1) {
      parent = byPath.get(`/${parts.slice(0, cut).join('/')}`) || null;
    }
    if (parent && !page.is_homepage) {
      children.set(parent.id, [...(children.get(parent.id) || []), page]);
    } else {
      roots.push(page);
    }
  });

  const inOrder = (a, b) => Number(b.is_homepage) - Number(a.is_homepage) || (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title);
  const walk = (list, depth) => [...list].sort(inOrder).flatMap((page) => [{ page, depth }, ...walk(children.get(page.id) || [], depth + 1)]);

  return walk(roots, 0);
};

/** The Search screen's page picker: every page, nested, with how it stands in search. */
export default function SearchPageList({ pages, selectedId, onSelect }) {
  const [hovered, setHovered] = useState(null);
  const rows = useMemo(() => nested(pages), [pages]);

  return (
    <ul onMouseLeave={() => setHovered(null)}>
      {rows.map(({ page, depth }) => {
        const state = searchStateOf(page);
        const active = selectedId === page.id;
        const draft = page.status !== 'published';

        return (
          <li key={page.id} style={{ paddingLeft: `${Math.min(depth, 3) * 0.875}rem` }}>
            <button
              type="button"
              onClick={() => onSelect(page.id)}
              onMouseEnter={() => setHovered(page.id)}
              aria-current={active ? 'true' : undefined}
              className="relative flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left"
            >
              {/* Like the inbox: the chosen page's highlight slides to the
                  next one chosen, and a wash follows the pointer. */}
              {active && (
                <Motion.span
                  layoutId="search-page-open"
                  className="absolute inset-0 rounded-lg bg-[var(--color-paper-3)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                />
              )}
              <AnimatePresence>
                {hovered === page.id && !active && (
                  <Motion.span
                    layoutId="search-page-hover"
                    className="absolute inset-0 rounded-lg bg-[var(--color-hover)]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                  />
                )}
              </AnimatePresence>

              <span className="relative min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className={`truncate font-medium ${draft ? 'text-[var(--color-muted)]' : active ? 'text-[var(--color-ink)]' : 'text-[var(--color-ink-2)]'}`}>
                    {page.title}
                  </span>
                  {page.is_homepage && <IconHome className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />}
                </span>
                <span className="font-data mt-0.5 block truncate text-[var(--color-muted)]">
                  {pathOf(page)}{draft && <span className="[font-family:var(--font-body)]"> · Draft</span>}
                </span>
              </span>

              <span className="relative shrink-0" title={state.label} style={{ color: state.tone }}>
                <SearchListing title={state.title} description={state.description} hidden={state.hidden} className="h-5 w-5" />
                <span className="sr-only">{state.label}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
