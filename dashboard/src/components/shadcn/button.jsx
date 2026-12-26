import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva } from "class-variance-authority";
import { cn } from "cn"

// shadcn's button, styled as the dashboard's: a pill, black for the main
// action, outlined for the rest, a red outline for deleting. On a touch
// screen every size is at least 44px tall, the smallest a thumb hits
// reliably; with a mouse they keep their compact sizes. A button that is
// switched off fades only after a quarter of a second, so one that is off
// just while a quick save runs does not flicker.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding font-medium whitespace-nowrap [transition:color_150ms,background-color_150ms,border-color_150ms,scale_100ms_ease-out] outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:active:not-aria-[haspopup]:scale-[0.97] disabled:pointer-events-none disabled:opacity-40 disabled:[transition:opacity_150ms_ease-out_250ms] aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-[var(--color-accent-strong)]",
        outline:
          "border-input bg-card text-foreground hover:bg-secondary aria-expanded:bg-secondary",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary",
        ghost:
          "text-muted-foreground hover:bg-secondary hover:text-foreground aria-expanded:bg-secondary aria-expanded:text-foreground",
        // Deleting is a red outline: red border and label on the plain
        // surface, never a solid red fill.
        destructive:
          "border-destructive bg-card text-destructive hover:bg-[var(--color-danger-soft)] focus-visible:ring-destructive/30",
        "destructive-outline":
          "border-input bg-transparent text-destructive hover:bg-[var(--color-danger-soft)] focus-visible:ring-destructive/30",
        "destructive-ghost":
          "text-muted-foreground hover:bg-[var(--color-danger-soft)] hover:text-destructive focus-visible:ring-destructive/30",
        // A green call to act, kept for moving a site forward, such as Update.
        go: "bg-[var(--color-go)] text-[var(--color-go-ink)] hover:bg-[var(--color-go-strong)]",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-9 gap-2 px-4 py-1.5 text-sm pointer-coarse:min-h-11",
        sm: "min-h-8 gap-2 px-3 py-1 text-[0.8125rem] pointer-coarse:min-h-11",
        lg: "min-h-11 gap-2.5 px-5 py-2.5 text-base",
        icon: "size-8 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
