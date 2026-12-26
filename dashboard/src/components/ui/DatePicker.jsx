import { useState } from 'react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/shadcn/popover';
import { DayPicker } from 'react-day-picker';
import { enGB } from 'react-day-picker/locale';
import { CalendarBlank, CaretLeft, CaretRight } from '../../lib/icons';
import { fromDay, toDay } from '../../lib/days';

const spelled = (day) => fromDay(day)?.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const classNames = {
  root: 'date-picker__calendar',
  months: 'relative',
  month_caption: 'flex h-9 items-center px-1.5 text-sm font-semibold text-[var(--color-ink)]',
  nav: 'absolute right-0 top-0 flex gap-0.5',
  button_previous: 'date-picker__step',
  button_next: 'date-picker__step',
  month_grid: 'mt-1 w-full border-collapse',
  weekdays: '',
  weekday: 'h-8 w-9 text-center text-[0.6875rem] font-medium text-[var(--color-muted)]',
  week: '',
  day: 'date-picker__day p-0 text-center',
  day_button: 'date-picker__day-button',
  today: 'date-picker__day--today',
  selected: 'date-picker__day--selected',
  outside: 'date-picker__day--outside',
  disabled: 'date-picker__day--disabled',
};

/**
 * A date, chosen from a calendar. The field shows the day written out; a
 * click opens the month in a popover (its own layer, so a dialog or card
 * never clips it), with the arrows (and the arrow keys) to move through it,
 * Today, and Clear when empty is allowed. A click away or Escape closes it.
 */
export default function DatePicker({ value, onChange, label, placeholder = 'Choose a date', clearable = true, noFuture = false }) {
  // With noFuture, the days after today cannot be chosen or browsed to.
  const latest = noFuture ? new Date() : undefined;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => fromDay(value) || new Date());

  const change = (next) => {
    // Opening shows the month of the chosen day, or this month.
    if (next) setMonth(fromDay(value) || new Date());
    setOpen(next);
  };

  const choose = (day) => {
    onChange(day);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={change}>
      <PopoverTrigger
        render={(
          <button
            type="button"
            aria-label={`${label}: ${value ? spelled(value) : 'not set'}`}
            className="field-control date-picker__field w-full"
          />
        )}
      >
        <CalendarBlank className="h-[18px] w-[18px] shrink-0 text-[var(--color-muted)]" />
        <span className={value ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]'}>{value ? spelled(value) : placeholder}</span>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        sideOffset={6}
        aria-label={label}
        className="date-picker__panel glass-panel w-[18.75rem] gap-0 rounded-[var(--radius-l)] p-3 text-[var(--color-ink)] ring-0"
      >
        <DayPicker
          mode="single"
          locale={enGB}
          autoFocus
          month={month}
          onMonthChange={setMonth}
          selected={fromDay(value)}
          onSelect={(date) => date && choose(toDay(date))}
          disabled={latest ? { after: latest } : undefined}
          endMonth={latest}
          showOutsideDays
          fixedWeeks
          classNames={classNames}
          components={{
            Chevron: ({ orientation }) => (orientation === 'left'
              ? <CaretLeft className="h-4 w-4" strokeWidth={2.25} />
              : <CaretRight className="h-4 w-4" strokeWidth={2.25} />),
          }}
        />
        <div className="mt-2 flex items-center justify-between border-t border-[var(--color-rule-2)] pt-2">
          <button type="button" className="date-picker__action" onClick={() => choose(toDay(new Date()))}>Today</button>
          {clearable && value && (
            <button type="button" className="date-picker__action text-[var(--color-muted)]" onClick={() => choose('')}>Clear</button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
