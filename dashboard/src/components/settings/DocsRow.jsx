import { useId, useState } from 'react';
import { BookOpen, CaretRight } from '../../lib/icons';

/**
 * The foot of a settings card: a ruled-off row that opens the card's how-to
 * in place, for whoever wires a site up to it. The panel slides open and
 * shut (a grid row easing between 0fr and 1fr, so it always lands on the
 * content's real height) and the caret turns to match.
 */

export default function DocsRow({ title, subtitle, children }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="mt-5 border-t border-[var(--color-hairline)] pt-5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((current) => !current)}
        className="group flex w-full items-center gap-4 rounded-xl text-left pointer-coarse:min-h-11 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-focus)]"
      >
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-paper-3)] text-[var(--color-ink-2)]"
        >
          <BookOpen className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-medium text-[var(--color-ink-2)] transition-colors group-hover:text-[var(--color-ink)]">{title}</span>
          <span className="block text-sm text-[var(--color-muted)]">{subtitle}</span>
        </span>
        <CaretRight
          className={`mr-1 h-4 w-4 shrink-0 text-[var(--color-muted)] transition-transform duration-300 ease-out motion-reduce:transition-none ${open ? 'rotate-90' : ''}`}
        />
      </button>
      <div
        id={panelId}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 pt-4 text-sm leading-6 text-[var(--color-ink-2)]">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
