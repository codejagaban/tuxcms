import { forwardRef } from 'react';
import { Card } from '@/components/shadcn/card';

/**
 * The right of the reading pane: who sent the open message, its actions,
 * why it was held if it was, and the message itself.
 */
const InboxReader = forwardRef(({ title, lines, actions, note, children }, ref) => (
  <section ref={ref} aria-label={`Message from ${title}`} className="scroll-mt-6 lg:sticky lg:top-6">
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-[var(--color-ink)]">{title}</h2>
          {lines.filter(Boolean).map((line, index) => (
            <p key={index} className="mt-0.5 text-[0.8125rem] text-[var(--color-muted)]">{line}</p>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {note && <p className="mt-4 text-[0.8125rem] text-[var(--color-muted)]">{note}</p>}
      <div className="mt-5 max-w-[68ch]">{children}</div>
    </Card>
  </section>
));

InboxReader.displayName = 'InboxReader';

export default InboxReader;
