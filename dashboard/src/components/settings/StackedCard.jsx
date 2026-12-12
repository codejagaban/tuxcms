import { useId } from 'react';

/**
 * A settings card whose list runs the full width: a heading, optionally led
 * by a bare icon, a line on what the card is for, then its rows.
 */
export default function StackedCard({ title, icon: Icon, tone = 'blue', description, children }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="work-surface px-5 py-5 sm:px-7 sm:py-6">
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold tracking-[-0.015em] text-[var(--color-ink)]">
        {Icon && <Icon className="size-5 shrink-0" style={{ color: `var(--tone-${tone})` }} />}
        {title}
      </h2>
      {description && <p className="mt-1.5 max-w-[72ch] text-sm leading-6 text-[var(--color-ink-2)]">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
