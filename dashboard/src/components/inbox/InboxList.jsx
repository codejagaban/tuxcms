import { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { Card } from '../ui/Card';
import { Pagination } from '../ui/Table';

const shortDate = (value) => (value
  ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(value))
  : '');

/**
 * The left of the reading pane: one line per message, a tick box on each
 * for deleting several at once, and the open one marked. `describe` says
 * what to show for an item: { title, preview, flag }.
 */
export default function InboxList({
  items, activeId, onOpen, selected, onToggle, onToggleAll, noun, describe, summary, actions, meta, onPage,
}) {
  const allTicked = items.length > 0 && items.every((item) => selected.includes(item.id));
  const [hovered, setHovered] = useState(null);

  return (
    <Card className="overflow-hidden">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule-2)] px-4 py-2.5 text-sm text-[var(--color-muted)]">
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            aria-label={`Select every ${noun} on this page`}
            className="h-4 w-4 accent-[var(--color-ink)]"
            checked={allTicked}
            ref={(box) => { if (box) box.indeterminate = selected.length > 0 && !allTicked; }}
            onChange={() => onToggleAll(allTicked ? [] : items.map((item) => item.id))}
          />
          {selected.length > 0
            ? <span className="font-medium text-[var(--color-ink)]">{selected.length} selected</span>
            : <span>{summary}</span>}
        </label>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      <ul onMouseLeave={() => setHovered(null)}>
        {items.map((item) => {
          const active = item.id === activeId;
          const ticked = selected.includes(item.id);
          const { title, preview, flag } = describe(item);
          return (
            <li
              key={item.id}
              onMouseEnter={() => setHovered(item.id)}
              className={`relative flex gap-3 border-b border-[var(--color-rule-2)] px-4 py-3 last:border-b-0 ${ticked && !active ? 'bg-[var(--color-hover)]' : ''}`}
            >
              {/* Like the sidebar: the open message's highlight slides to the
                  next one opened, and a wash follows the pointer. */}
              {active && (
                <Motion.span
                  layoutId={`${noun}-open`}
                  className="absolute inset-0 bg-[var(--color-paper-3)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 38 }}
                />
              )}
              <AnimatePresence>
                {hovered === item.id && !active && !ticked && (
                  <Motion.span
                    layoutId={`${noun}-hover`}
                    className="absolute inset-0 bg-[var(--color-hover)]"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                  />
                )}
              </AnimatePresence>
              <input
                type="checkbox"
                aria-label={`Select the ${noun} from ${title}`}
                className="relative mt-1 h-4 w-4 shrink-0 accent-[var(--color-ink)]"
                checked={ticked}
                onChange={() => onToggle(item.id)}
              />
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onOpen(item.id)}
                className="relative min-w-0 flex-1 text-left"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className={`truncate text-sm text-[var(--color-ink)] ${active ? 'font-semibold' : 'font-medium'}`}>{title}</span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">{shortDate(item.created_at)}</span>
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-[var(--color-muted)]">{preview}</span>
                {flag && <span className="mt-1 block text-xs font-medium text-[var(--color-ink-2)]">{flag}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      {meta.last_page > 1 && <Pagination currentPage={meta.current_page} totalPages={meta.last_page} onPageChange={onPage} />}
    </Card>
  );
}
