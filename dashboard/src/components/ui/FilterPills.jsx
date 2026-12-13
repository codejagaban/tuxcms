import { useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { ToggleGroup, ToggleGroupItem } from '@/components/shadcn/toggle-group';

/**
 * A row of filters that moves like the sidebar: one filled pill that slides
 * to the chosen filter, and a soft wash that follows the pointer between the
 * others. Built on shadcn's toggle group, so the arrow keys move between them.
 * `options` is [{ value, label }]; `id` keeps each row's pill its own.
 */
export default function FilterPills({ id, label, options, value, onChange }) {
  const [hovered, setHovered] = useState(null);
  const keyOf = (option) => String(options.indexOf(option));
  const chosen = options.find((option) => option.value === value);

  return (
    <ToggleGroup
      aria-label={label}
      value={chosen ? [keyOf(chosen)] : []}
      onValueChange={(keys) => {
        // Pressing the chosen filter again keeps it chosen.
        if (keys.length) onChange(options[Number(keys[0])].value);
      }}
      onMouseLeave={() => setHovered(null)}
    >
      {options.map((option) => {
        const key = keyOf(option);
        const active = option === chosen;
        return (
          <ToggleGroupItem
            key={key}
            value={key}
            onMouseEnter={() => setHovered(key)}
            onFocus={() => setHovered(key)}
            onBlur={() => setHovered(null)}
          >
            {active && (
              <Motion.span
                layoutId={`${id}-current`}
                className="absolute inset-0 rounded-full bg-[var(--color-accent)]"
                transition={{ type: 'spring', stiffness: 420, damping: 38 }}
              />
            )}
            <AnimatePresence>
              {hovered === key && !active && (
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
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
