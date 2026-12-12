import { Check, CircleNotch } from '../../lib/icons';

/*
 * How the dashboard says something worked: in the button that did it, or in
 * a short line beside it. Never a toast. Toasts are kept for failures, which
 * need reading.
 *
 *   const [done, flash] = useDone();   // from lib/useDone
 *   await save(); flash('Saved');
 *
 * In a button that stays on screen, swap its icon with <ActionIcon> and its
 * word with `done || 'Save'`. When the button goes away (a dialog closes, a
 * row is deleted), put <DoneNote>{done}</DoneNote> beside the button that is
 * still there, such as the page's main action.
 */

/**
 * A button's icon through an action: its own icon, a spinner while it works,
 * then a green tick. `onAccent` is for the black main button, where the
 * tick needs a lighter green to show.
 */
export function ActionIcon({ busy, done, icon: Icon, onAccent = false, className = '' }) {
  if (busy) return <CircleNotch data-icon="inline-start" className={`animate-spin ${className}`} />;
  if (done) {
    return (
      <Check
        data-icon="inline-start"
        strokeWidth={2.5}
        className={`${onAccent ? 'text-[var(--color-success-on-accent)]' : 'text-[var(--color-success)]'} ${className}`}
      />
    );
  }
  return Icon ? <Icon data-icon="inline-start" className={className} /> : null;
}

/**
 * A short result line with a green tick, set beside a button. It stays in the
 * page empty so screen readers hear it when it fills.
 */
export function DoneNote({ children, className = '' }) {
  return (
    <span aria-live="polite" className={`inline-flex min-w-0 items-center gap-1.5 text-sm text-[var(--color-ink-2)] ${className}`}>
      {children && (
        <>
          <Check className="size-4 shrink-0 text-[var(--color-success)]" strokeWidth={2.25} />
          <span className="truncate">{children}</span>
        </>
      )}
    </span>
  );
}

/**
 * A button's word that never changes the button's width. Every word the
 * button can say is laid in the same spot and only the current one shows, so
 * the button is always as wide as its longest word and nothing beside it
 * moves when it goes from Publish to Publishing… to Published.
 */
export function StableLabel({ words, current }) {
  return (
    <span className="grid" aria-live="polite">
      {words.map((word) => (
        <span
          key={word}
          aria-hidden={word !== current}
          className={`col-start-1 row-start-1 text-center ${word === current ? '' : 'invisible'}`}
        >
          {word}
        </span>
      ))}
    </span>
  );
}

/**
 * Everything inside an action button: its icon and word at rest, a spinner
 * and word while it works, a green tick and word when it is done. Every one
 * of those is laid in the same spot and only the current one shows, so the
 * button is always as wide as its widest state and never pushes what is
 * beside it, whether or not it has an icon at rest.
 *
 *   <Button onClick={save} disabled={saving}>
 *     <ActionLabel label="Save" busy={saving} busyLabel="Saving…" done={done} doneWords={['Saved']} onAccent />
 *   </Button>
 */
export function ActionLabel({ icon: Icon, label, busy = false, busyLabel, done, doneWords, onAccent = false }) {
  const tick = onAccent ? 'text-[var(--color-success-on-accent)]' : 'text-[var(--color-success)]';
  const words = doneWords || (done ? [done] : []);
  const states = [
    { key: 'rest', on: !busy && !done, mark: Icon ? <Icon className="size-4 shrink-0" /> : null, word: label },
    { key: 'busy', on: busy, mark: <CircleNotch className="size-4 shrink-0 animate-spin" />, word: busyLabel || label },
    ...words.map((word) => ({
      key: `done-${word}`,
      on: !busy && done === word,
      mark: <Check className={`size-4 shrink-0 ${tick}`} strokeWidth={2.5} />,
      word,
    })),
  ];

  return (
    <span className="grid" aria-live="polite">
      {states.map((state) => (
        <span
          key={state.key}
          aria-hidden={!state.on}
          className={`col-start-1 row-start-1 inline-flex items-center justify-center gap-2 ${state.on ? '' : 'invisible'}`}
        >
          {state.mark}
          {state.word}
        </span>
      ))}
    </span>
  );
}
