import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox"
import { cn } from "cn"
import { Check as CheckIcon, Minus as MinusIcon } from "@/lib/icons"

// shadcn's checkbox, dressed as the dashboard's: a small square that fills
// with ink when ticked, and shows a dash when only some of a list is ticked.
function Checkbox({ className, ...props }) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--color-rule)] bg-card text-primary-foreground transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 hover:border-[var(--color-ink-2)] focus-visible:border-[var(--color-ink-2)] focus-visible:ring-3 focus-visible:ring-[var(--color-wash)] disabled:cursor-not-allowed disabled:opacity-50 data-checked:border-primary data-checked:bg-primary data-indeterminate:border-primary data-indeterminate:bg-primary",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current [&>svg]:size-3"
      >
        {props.indeterminate ? <MinusIcon strokeWidth={2.25} /> : <CheckIcon strokeWidth={2.25} />}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
