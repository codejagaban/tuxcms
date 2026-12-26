import { Toggle as TogglePrimitive } from "@base-ui/react/toggle"
import { cva } from "class-variance-authority"
import { cn } from "cn"

// shadcn's toggle, dressed as the dashboard's: round, the text a shade darker
// on hover, a grey focus ring. The dashboard's switches draw their own sliding
// highlight behind the pressed one, so pressing adds no fill here.
const toggleVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-medium whitespace-nowrap outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-[var(--color-rule-2)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "text-[var(--color-ink-2)] hover:text-[var(--color-ink)] data-[pressed]:text-[var(--color-accent-ink)]",
        icon:
          "text-[var(--color-muted)] hover:text-[var(--color-ink)] data-[pressed]:text-[var(--color-ink)] [&_svg]:size-[18px]",
      },
      size: {
        default: "min-h-8 px-3.5 text-[0.8125rem] pointer-coarse:min-h-11",
        icon: "h-10 w-11 pointer-coarse:h-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
