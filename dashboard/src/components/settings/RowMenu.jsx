import { DotsThree } from '../../lib/icons';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/shadcn/dropdown-menu';

/**
 * The ⋯ at the end of a row: a short menu of what can be done to it, on
 * shadcn's dropdown menu. It closes on a click elsewhere, on Escape, and once
 * an item is chosen; the arrow keys move between items.
 */
export default function RowMenu({ label, items }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className="grid size-8 place-items-center rounded-full text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] data-popup-open:bg-[var(--color-paper-3)] data-popup-open:text-[var(--color-ink)]"
      >
        <DotsThree className="size-5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          {items.map((item) => (
            <DropdownMenuItem
              key={item.label}
              variant={item.danger ? 'destructive' : 'default'}
              onClick={item.onSelect}
            >
              {item.icon}
              {item.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
