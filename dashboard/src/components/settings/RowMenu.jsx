import { useEffect, useId, useRef, useState } from 'react';
import { DotsThree } from '../../lib/icons';

/**
 * The ⋯ at the end of a row: a short menu of what can be done to it. It
 * closes on a click elsewhere, on Escape, and once an item is chosen.
 */
export default function RowMenu({ label, items }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const key = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    root.current?.querySelector('[role="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        className="grid h-8 w-8 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
      >
        <DotsThree className="h-5 w-5" />
      </button>
      {open && (
        <div
          id={menuId}
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 min-w-44 rounded-xl bg-[var(--color-paper)] p-1 shadow-[0_6px_16px_-6px_oklch(0%_0_0/.18),inset_0_0_0_1px_var(--color-hairline)]"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); item.onSelect(); }}
              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${item.danger
                ? 'text-[var(--color-danger-ink)] hover:bg-[var(--color-danger-soft)]'
                : 'text-[var(--color-ink-2)] hover:bg-[var(--color-hover)]'}`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
