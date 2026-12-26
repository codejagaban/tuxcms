import { useId } from 'react';
import IconTile from '../ui/IconTile';

/**
 * One group of settings: what it is on the left, its fields on the right, and
 * its own Save along the bottom. Below 64rem the two halves stack. An icon,
 * if given, sits before the title on a soft tile of the
 * section's own colour (`tone`, one of the --tone-* tokens).
 */
export default function SettingsCard({ title, icon: Icon, tone = 'blue', description, children, footer, status }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="work-surface">
      <div className="grid gap-x-12 gap-y-5 px-5 py-5 sm:px-6 sm:py-6 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]">
        <header>
          <h2 id={headingId} className="flex items-center gap-2.5 text-base font-semibold tracking-[-0.01em] text-[var(--color-ink)]">
            {Icon && <IconTile icon={Icon} tone={`var(--tone-${tone})`} />}
            {title}
          </h2>
          {description && <p className="mt-1.5 max-w-[46ch] text-sm leading-6 text-[var(--color-muted)]">{description}</p>}
        </header>
        <div className="min-w-0">{children}</div>
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-[var(--color-rule-2)] px-5 py-3 sm:px-6">
          {status && <p className="mr-auto text-[0.8125rem] text-[var(--color-muted)]">{status}</p>}
          {footer}
        </div>
      )}
    </section>
  );
}
