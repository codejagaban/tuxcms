import { useEffect, useId, useRef } from 'react';

/**
 * A list kept as one item per line, edited the way it reads on the site:
 * each item on its own row behind the same tick the live page draws. Enter
 * starts a new item, Backspace on an empty one removes it, the arrow keys
 * move between items, and pasting several lines makes several items. The
 * value stays a newline-separated string; blank items are dropped on save.
 */
export default function ListField({ label, name, value, onChange, help, placeholder = 'Add an item' }) {
  const labelId = useId();
  const helpId = useId();
  const inputs = useRef([]);
  const focusNext = useRef(null);

  // The list always ends on an empty row to type the next item into.
  const items = (value || '').split('\n');
  if (items[items.length - 1] !== '') items.push('');

  useEffect(() => {
    if (focusNext.current === null) return;
    const [index, caret] = focusNext.current;
    focusNext.current = null;
    const input = inputs.current[index];
    if (!input) return;
    input.focus();
    const at = caret === 'end' ? input.value.length : caret;
    input.setSelectionRange(at, at);
  });

  const commit = (next, focus) => {
    // Trailing empty rows are not kept; the field adds its own.
    while (next.length > 1 && next[next.length - 1] === '' && next[next.length - 2] === '') next.pop();
    if (focus) focusNext.current = focus;
    onChange({ target: { name, value: next.join('\n').replace(/\n+$/, '') } });
  };

  const keyDown = (event, index) => {
    const input = event.currentTarget;
    const { selectionStart: start, selectionEnd: end } = input;
    if (event.key === 'Enter') {
      event.preventDefault();
      const text = items[index];
      const next = [...items];
      next.splice(index, 1, text.slice(0, start), text.slice(end));
      commit(next, [index + 1, 0]);
    } else if (event.key === 'Backspace' && start === 0 && end === 0 && index > 0) {
      event.preventDefault();
      const previous = items[index - 1];
      const next = [...items];
      next.splice(index - 1, 2, previous + items[index]);
      commit(next, [index - 1, previous.length]);
    } else if (event.key === 'ArrowUp' && index > 0) {
      event.preventDefault();
      inputs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowDown' && index < items.length - 1) {
      event.preventDefault();
      inputs.current[index + 1]?.focus();
    }
  };

  const paste = (event, index) => {
    const text = event.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    event.preventDefault();
    const input = event.currentTarget;
    const current = items[index];
    const lines = text.replace(/\r/g, '').split('\n').map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''));
    lines[0] = current.slice(0, input.selectionStart) + lines[0];
    const last = lines.length - 1;
    const caret = lines[last].length;
    lines[last] += current.slice(input.selectionEnd);
    const next = [...items];
    next.splice(index, 1, ...lines);
    commit(next, [index + last, caret]);
  };

  const edit = (index, text) => {
    const next = [...items];
    next[index] = text;
    commit(next);
  };

  return (
    <div className="mt-5 flex flex-col text-sm font-medium">
      <span id={labelId}>{label}</span>
      <ul
        aria-labelledby={labelId}
        aria-describedby={help ? helpId : undefined}
        className="list-field mt-1.5 grid gap-1 rounded-[1.25rem] bg-[var(--color-field)] px-4 py-3 font-normal"
      >
        {items.map((item, index) => (
          // Rows are positional: an item's place is its identity here.
          <li key={index} className="flex items-center gap-2.5">
            <svg
              viewBox="0 0 16 16"
              aria-hidden="true"
              className={`size-4 shrink-0 transition-opacity ${item ? 'opacity-100' : 'opacity-30'}`}
            >
              <circle cx="8" cy="8" r="8" fill="var(--color-ink)" />
              <path d="M4.8 8.2l2.2 2.2 4.2-4.5" fill="none" stroke="var(--color-paper)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input
              ref={(node) => { inputs.current[index] = node; }}
              type="text"
              value={item}
              aria-label={`${label}, item ${index + 1}`}
              placeholder={index === items.length - 1 ? placeholder : undefined}
              onChange={(event) => edit(index, event.target.value)}
              onKeyDown={(event) => keyDown(event, index)}
              onPaste={(event) => paste(event, index)}
              className="min-w-0 flex-1 bg-transparent py-1 text-sm text-[var(--color-ink)] outline-none placeholder:text-[var(--color-muted)]"
            />
          </li>
        ))}
      </ul>
      {help && <span id={helpId} className="mt-1 text-xs font-normal text-[var(--color-muted)]">{help}</span>}
    </div>
  );
}
