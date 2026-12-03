import { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';

/**
 * A row of filters that moves like the sidebar: one filled pill that slides
 * to the chosen filter, and a soft wash that follows the pointer between the
 * others. `options` is [{ value, label }]; `id` keeps each row's pill its own.
 */
export default function FilterPills({ id, label, options, value, onChange }) {
  const [hovered, setHovered] = useState(null);

  return (
    <div className="flex flex-wrap gap-1" role="group" aria-label={label} onMouseLeave={() => setHovered(null)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            onMouseEnter={() => setHovered(option.value)}
            onFocus={() => setHovered(option.value)}
            onBlur={() => setHovered(null)}
            className={`relative min-h-8 rounded-full px-3.5 text-[13px] font-medium transition-colors duration-200 ${
              active ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-ink-2)] hover:text-[var(--color-ink)]'
            }`}
          >
            {active && (
              <Motion.span
                layoutId={`${id}-current`}
                className="absolute inset-0 rounded-full bg-[var(--color-accent)]"
                transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              />
            )}
            <AnimatePresence>
              {hovered === option.value && !active && (
                <Motion.span
                  layoutId={`${id}-hover`}
                  className="absolute inset-0 rounded-full bg-[var(--color-wash)]"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                />
              )}
            </AnimatePresence>
            <span className="relative">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
