import { useId, useState } from 'react';
import { BookOpen } from '../../lib/icons';

/**
 * The foot of a settings card: a ruled-off row that opens the card's how-to
 * in place, for whoever wires a site up to it.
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
        className="group flex w-full items-center gap-4 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-focus)]"
      >
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,oklch(74%_0.1_215)_18%,var(--color-paper))] text-[oklch(60%_0.1_215)]"
        >
          <BookOpen className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-medium text-[var(--color-ink-2)] transition-colors group-hover:text-[var(--color-ink)]">{title}</span>
          <span className="block text-sm text-[var(--color-muted)]">{subtitle}</span>
        </span>
      </button>
      {open && (
        <div id={panelId} className="mt-4 space-y-3 text-sm leading-6 text-[var(--color-ink-2)]">
          {children}
        </div>
      )}
    </div>
  );
}
