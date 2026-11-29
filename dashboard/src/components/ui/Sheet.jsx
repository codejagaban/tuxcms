import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from '../../lib/icons';

/**
 * A panel that slides in from the right edge over a veil, for the details of
 * one thing in a list. It closes on Escape, on the close button and on a
 * click outside it, and gives focus back to whatever opened it.
 */
export default function Sheet({ isOpen, onClose, title, subtitle, children, footer, 'aria-label': label }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const opener = document.activeElement;
    panelRef.current?.focus();
    const onKeyDown = (event) => {
      // A dialog opened from the sheet (a confirmation) answers Escape first.
      const open = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (open[open.length - 1] !== panelRef.current) return;
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="glass-veil enter-fade absolute inset-0" onClick={onClose} />
      <aside
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={label || (typeof title === 'string' ? title : 'Details')}
        className="enter-side absolute inset-y-0 right-0 flex w-full max-w-[460px] flex-col border-l border-[var(--color-rule-2)] bg-[var(--color-paper)] outline-none"
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--color-rule-2)] px-6 pb-5 pt-6">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold tracking-[-0.02em] text-[var(--color-ink)]">{title}</h2>
            {subtitle && <div className="mt-1 text-sm text-[var(--color-muted)]">{subtitle}</div>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <footer className="border-t border-[var(--color-rule-2)] px-6 py-4">{footer}</footer>}
      </aside>
    </div>,
    document.body
  );
}
