import { useState } from 'react';
import { Checkbox } from '@/components/shadcn/checkbox';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { Card } from '../ui/Card';
import { Pagination } from '../ui/Table';

const shortDate = (value) => (value
  ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(value))
  : '');

/**
 * The left of the reading pane: one line per message, a tick box on each
 * for deleting several at once, and the open one marked. Unread messages
 * (item.unread) sit on a pale blue wash with a blue mark, the name in
 * heavier type and the date in blue, the way a mail app shows them. `describe` says what to show for an item: { title, preview, flag }.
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
          <Checkbox
            aria-label={`Select every ${noun} on this page`}
            checked={allTicked}
            indeterminate={selected.length > 0 && !allTicked}
            onCheckedChange={() => onToggleAll(allTicked ? [] : items.map((item) => item.id))}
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
              className={`relative flex gap-3 border-b border-[var(--color-rule-2)] px-4 py-3 last:border-b-0 ${ticked && !active ? 'bg-[var(--color-hover)]' : item.unread ? 'bg-[var(--color-blue-soft)]' : ''}`}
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
              <Checkbox
                aria-label={`Select the ${noun} from ${title}`}
                className="mt-1"
                checked={ticked}
                onCheckedChange={() => onToggle(item.id)}
              />
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onOpen(item.id)}
                className="relative min-w-0 flex-1 text-left"
              >
                {item.unread && <span className="sr-only">Unread. </span>}
                <span className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2">
                    {item.unread && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--color-blue)]" />}
                    <span className={`truncate text-sm ${item.unread ? 'font-semibold text-[var(--color-ink)]' : 'font-normal text-[var(--color-ink-2)]'}`}>{title}</span>
                  </span>
                  <span className={`shrink-0 text-xs ${item.unread ? 'font-semibold text-[var(--color-blue-ink)]' : 'text-[var(--color-muted)]'}`}>{shortDate(item.created_at)}</span>
                </span>
                <span className={`mt-0.5 block truncate text-[13px] ${item.unread ? 'text-[var(--color-ink-2)]' : 'text-[var(--color-muted)]'}`}>{preview}</span>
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
