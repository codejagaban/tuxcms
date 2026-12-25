import { useId } from 'react';
import IconTile from '../ui/IconTile';

/**
 * A settings card whose list runs the full width: a heading, optionally led
 * by an icon on a soft tile of its colour, a line on what the card is for, then its rows.
 */
export default function StackedCard({ title, icon: Icon, tone = 'blue', description, children }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="work-surface px-5 py-5 sm:px-7 sm:py-6">
      <h2 id={headingId} className="flex items-center gap-2.5 text-base font-semibold tracking-[-0.01em] text-[var(--color-ink)]">
        {Icon && <IconTile icon={Icon} tone={`var(--tone-${tone})`} />}
        {title}
      </h2>
      {description && <p className="mt-1.5 max-w-[72ch] text-sm leading-6 text-[var(--color-ink-2)]">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
