import { Plus } from '../../lib/icons';

const TONES = {
  // Blue, the dashboard's colour for adding.
  blue: {
    row: 'border-[color-mix(in_oklch,var(--color-blue)_50%,transparent)] text-[var(--color-blue-ink)] hover:border-[var(--color-blue)] hover:bg-[var(--color-blue-soft)]',
    plus: 'bg-[var(--color-blue-soft)] group-hover:bg-[var(--color-paper)]',
  },
  // Quiet grey, for a list that should not shout.
  neutral: {
    row: 'border-[var(--color-rule)] text-[var(--color-ink-2)] hover:border-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]',
    plus: 'bg-[var(--color-paper-3)] group-hover:bg-[var(--color-paper)]',
  },
};

/**
 * The way into a new item in a settings list: a dashed row that opens the
 * form in its place.
 */
export default function AddRow({ children, onClick, tone = 'blue' }) {
  const colours = TONES[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border border-dashed px-4 text-[15px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${colours.row}`}
    >
      <span aria-hidden="true" className={`grid h-7 w-7 place-items-center rounded-lg transition-colors duration-150 ${colours.plus}`}>
        <Plus className="h-4 w-4" />
      </span>
      {children}
    </button>
  );
}
