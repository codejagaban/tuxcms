import { useId } from 'react';

/**
 * A settings card whose list runs the full width: a heading, optionally led
 * by a small mark, a line on what the card is for, then its rows.
 */
export default function StackedCard({ title, mark, description, children }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="work-surface px-5 py-5 sm:px-7 sm:py-6">
      <h2 id={headingId} className="flex items-center gap-2.5 text-lg font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
        {mark}
        {title}
      </h2>
      {description && <p className="mt-1.5 max-w-[72ch] text-sm leading-6 text-[var(--color-ink-2)]">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** The key mark: a small filled square in the card's colour, the key in white. */
export function KeyMark({ tone, children }) {
  return (
    <span
      aria-hidden="true"
      className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px] text-white"
      style={{ background: tone }}
    >
      {children}
    </span>
  );
}
