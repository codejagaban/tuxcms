import { motion as Motion } from 'motion/react';
import { ToggleGroup, ToggleGroupItem } from '@/components/shadcn/toggle-group';
import { List, SquaresFour } from '../../lib/icons';

const VIEWS = [['list', 'List', List], ['gallery', 'Gallery', SquaresFour]];

/**
 * Round buttons with a highlight that slides to the one chosen, built on
 * shadcn's toggle group. By default the choice of list or gallery; `options`
 * lists others as [value, label, Icon].
 */
export default function ViewSwitch({ view, onChange, id, options = VIEWS, label: groupLabel = 'View', suffix = ' view' }) {
  return (
    <ToggleGroup
      aria-label={groupLabel}
      variant="icon"
      size="icon"
      value={[view]}
      onValueChange={(values) => { if (values.length) onChange(values[0]); }}
      className="shrink-0 flex-nowrap gap-0.5 rounded-full bg-[var(--color-paper-3)] p-0.5"
    >
      {options.map(([value, label, Icon]) => (
        <ToggleGroupItem key={value} value={value} aria-label={`${label}${suffix}`} title={`${label}${suffix}`}>
          {view === value && (
            <Motion.span
              layoutId={id}
              className="absolute inset-0 rounded-full bg-[var(--color-paper)] shadow-[var(--glass-chip-edge)]"
              transition={{ type: 'spring', stiffness: 460, damping: 40 }}
            />
          )}
          <Icon className="relative" />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
