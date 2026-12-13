import { forwardRef, useId, useState } from 'react';
import { Input as InputControl } from '@/components/shadcn/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/shadcn/input-group';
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
        {password ? (
          <InputGroup>
            <InputGroupInput
              ref={ref}
              id={inputId}
              type={visible ? 'text' : 'password'}
              aria-invalid={error ? 'true' : undefined}
              aria-describedby={error ? errorId : undefined}
              className={className}
              {...props}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                onClick={() => setVisible((shown) => !shown)}
                aria-label={visible ? 'Hide the password' : 'Show the password'}
                aria-pressed={visible}
              >
                {visible ? <EyeSlash /> : <Eye />}
              </InputGroupButton>
            </InputGroupAddon>
          </InputGroup>
        ) : (
          <InputControl
            ref={ref}
            id={inputId}
            type={type}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
            className={className}
            {...props}
          />
        )}
        {error && (
          <p id={errorId} className="mt-1.5 min-h-[1lh] text-sm font-medium text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
