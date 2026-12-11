import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Input } from '@/components/shadcn/input';
import { CaretDown, Plus, X } from '../../lib/icons';

const clean = (raw) => raw.trim().replace(/\s+/g, ' ').slice(0, 100);

/**
 * The author of a post, chosen from a dropdown of names.
 *
 * Clicking the field opens every author, with how many posts each has.
 * Typing narrows the list, and a name not on it yet is offered as "Add",
 * which `onCreate` saves before it is chosen. The arrow keys move through
 * the list, Enter picks, Escape closes.
 *
 * `authors` are { id, name, posts_count } as the authors endpoint gives them;
 * `value` is the chosen author's id, or '' for none.
 */
export default function AuthorPicker({ value, onChange, authors = [], onCreate, label = 'Author' }) {
  const [query, setQuery] = useState(null);
  const [active, setActive] = useState(0);
  const [adding, setAdding] = useState(false);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const baseId = useId();
  const inputId = `${baseId}-input`;
  const listId = `${baseId}-list`;

  const chosen = authors.find((author) => String(author.id) === String(value));
  const open = query !== null;

  const options = useMemo(() => {
    const typed = clean(query || '');
    const needle = typed.toLowerCase();
    const known = authors
      .filter((author) => !needle || author.name.toLowerCase().includes(needle))
      .map((author) => ({ kind: 'known', ...author }));
    const exact = authors.some((author) => author.name.toLowerCase() === needle);
    return typed && !exact ? [...known, { kind: 'new', name: typed }] : known;
  }, [authors, query]);

  const current = Math.min(active, Math.max(options.length - 1, 0));
  const showList = open && options.length > 0;
  const activeId = showList ? `${listId}-${current}` : undefined;

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current, open]);

  const close = () => { setQuery(null); setActive(0); };

  const pick = async (option) => {
    if (option.kind === 'known') {
      onChange(option.id);
      close();
      return;
    }
    setAdding(true);
    try {
      const author = await onCreate(option.name);
      if (author) onChange(author.id);
      close();
    } finally {
      setAdding(false);
    }
  };

  const onKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { setQuery(''); return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(options.length ? (current + step + options.length) % options.length : 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (showList && options[current]) pick(options[current]);
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    }
  };

  return (
    <div className="relative">
      <label htmlFor={inputId} className="sr-only">{label}</label>
      <div className="relative">
        <Input
          id={inputId}
          ref={inputRef}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          autoComplete="off"
          // Shows the chosen name until the field is used to look for another.
          value={open ? query : chosen?.name || ''}
          maxLength={100}
          disabled={adding}
          onFocus={() => setQuery('')}
          onClick={() => { if (!open) setQuery(''); }}
          onBlur={close}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={onKeyDown}
          placeholder={open && chosen ? chosen.name : authors.length ? 'Choose or add an author' : 'Add an author'}
          className={`${chosen ? 'pr-16' : 'pr-9'}`}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)]">
          <CaretDown className="h-4 w-4" />
        </span>
        {chosen && !open && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Remove ${chosen.name} as the author`}
            title="No author"
            className="absolute right-8 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)]"
          >
            <X className="h-3.5 w-3.5" weight="bold" />
          </button>
        )}
      </div>
      {showList && (
        <ul
          id={listId}
          ref={listRef}
          role="listbox"
          aria-label="Authors"
          className="tag-menu glass-panel enter-drop"
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <li
              key={option.kind === 'new' ? `new:${option.name}` : option.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option.kind === 'known' && String(option.id) === String(value)}
              data-active={index === current}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(option)}
              className="tag-menu__option"
            >
              {option.kind === 'new' ? (
                <>
                  <Plus className="h-4 w-4 shrink-0 text-[var(--color-muted)]" weight="bold" />
                  <span className="min-w-0 flex-1 truncate">Add “{option.name}”</span>
                </>
              ) : (
                <>
                  <span className={`min-w-0 flex-1 truncate ${String(option.id) === String(value) ? 'font-semibold' : ''}`}>{option.name}</span>
                  <span className="shrink-0 text-xs text-[var(--color-muted)]">{option.posts_count} {option.posts_count === 1 ? 'post' : 'posts'}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
