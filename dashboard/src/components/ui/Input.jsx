import { forwardRef, useId } from 'react';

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

    return (
      <div className={`flex flex-col ${containerClassName}`}>
        {label && (
          <label htmlFor={inputId} className="mb-1.5 text-sm font-medium text-[var(--color-ink-2)]">
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          type={type}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`field-control ${
            error ? 'border-[var(--color-danger)]' : ''
          } ${className}`}
          {...props}
        />
        {error && (
          <p id={errorId} className="mt-1.5 min-h-[1lh] text-sm font-medium text-[var(--color-danger)]">{error}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
