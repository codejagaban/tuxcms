import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva } from "class-variance-authority"
import { cn } from "cn"

import { Archive, CheckCircle, Clock, PencilSimpleLine, WarningCircle, XCircle } from "@/lib/icons"

// shadcn's badge, dressed as the dashboard's status: a soft tinted capsule
// holding a small icon and the word, in one colour. Each status brings its own
// icon, so the colour is never the only thing that says what it means.
const badgeVariants = cva(
  "inline-flex h-6 w-fit shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-2 text-xs font-medium whitespace-nowrap [&>svg]:pointer-events-none [&>svg]:size-3.5 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-[var(--color-paper-3)] text-[var(--color-neutral)]",
        primary: "bg-[var(--color-blue-soft)] text-[var(--color-blue-ink)]",
        success: "bg-[var(--color-success-soft)] text-[var(--color-success-ink)]",
        warning: "bg-[var(--color-warn-soft)] text-[var(--color-warn-ink)]",
        danger: "bg-[var(--color-danger-soft)] text-[var(--color-danger-ink)]",
        published: "bg-[var(--color-success-soft)] text-[var(--color-success-ink)]",
        draft: "bg-[var(--color-paper-3)] text-[var(--color-neutral)]",
        pending: "bg-[var(--color-warn-soft)] text-[var(--color-warn-ink)]",
        archived: "bg-[var(--color-danger-soft)] text-[var(--color-danger-ink)]",
        closed: "bg-[var(--color-danger-soft)] text-[var(--color-danger-ink)]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const icons = {
  success: CheckCircle,
  warning: WarningCircle,
  danger: WarningCircle,
  published: CheckCircle,
  draft: PencilSimpleLine,
  pending: Clock,
  archived: Archive,
  closed: XCircle,
}

function Badge({
  className,
  variant = "default",
  render,
  children,
  ...props
}) {
  const Icon = icons[variant]
  return useRender({
    defaultTagName: "span",
    props: mergeProps({
      className: cn(badgeVariants({ variant }), className),
      children: (
        <>
          {Icon && <Icon aria-hidden="true" />}
          <span className="first-letter:uppercase">{children}</span>
        </>
      ),
    }, props),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
