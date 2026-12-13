import { forwardRef, useId, useState } from 'react';
import { cn } from 'cn';
import { Input as InputControl } from '@/components/shadcn/input';
import { Eye, EyeSlash } from '@/lib/icons';

const Input = forwardRef(
  (
    {
      label,
      error,
      type = 'text',
      className = '',
      containerClassName = '',
      id,
      ...props
    },
    ref
  ) => {
    // The label names its box, and an error is read out with it.
    const generated = useId();
    const inputId = id || generated;
    const errorId = `${inputId}-error`;
    // A password box has an eye, so what was typed can be checked.
    const [visible, setVisible] = useState(false);
    const password = type === 'password';

    return (
      <div className={`flex flex-col ${containerClassName}`}>
        {label && (
          <label htmlFor={inputId} className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">
            {label}
          </label>
        )}
        <div className="relative">
          <InputControl
            ref={ref}
            id={inputId}
            type={password && visible ? 'text' : type}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(password && 'pr-11', className)}
            {...props}
          />
          {password && (
            <button
              type="button"
              onClick={() => setVisible((shown) => !shown)}
              aria-label={visible ? 'Hide the password' : 'Show the password'}
              aria-pressed={visible}
              className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-[var(--color-muted)] outline-none transition-colors hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-[var(--color-rule-2)]"
            >
              {visible ? <EyeSlash className="size-4" /> : <Eye className="size-4" />}
            </button>
          )}
        </div>
        {error && (
          <p id={errorId} className="mt-1.5 min-h-[1lh] text-sm font-medium text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
