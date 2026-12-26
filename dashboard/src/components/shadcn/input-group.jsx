import { cva } from "class-variance-authority"
import { cn } from "cn"

import { Button } from "@/components/shadcn/button"
import { Input } from "@/components/shadcn/input"
import { Textarea } from "@/components/shadcn/textarea"

// shadcn's input group, dressed as the dashboard's: the field keeps the shared
// field-control look, edge and focus ring and all, and an addon sits inside
// its start or end, with the text kept clear of it.
function InputGroup({
  className,
  ...props
}) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn(
        "group/input-group relative w-full has-[[data-align=inline-end]]:[&_[data-slot=input-group-control]]:pr-11 has-[[data-align=inline-start]]:[&_[data-slot=input-group-control]]:pl-11",
        className
      )}
      {...props}
    />
  )
}

const inputGroupAddonVariants = cva(
  "absolute top-1/2 flex -translate-y-1/2 items-center gap-1 text-[var(--color-muted)] [&>svg:not([class*='size-'])]:size-4",
  {
    variants: {
      align: {
        "inline-start": "left-1.5",
        "inline-end": "right-1.5",
      },
    },
    defaultVariants: {
      align: "inline-start",
    },
  }
)

function InputGroupAddon({
  className,
  align = "inline-start",
  ...props
}) {
  return (
    <div
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(inputGroupAddonVariants({ align }), className)}
      {...props}
    />
  )
}

const inputGroupButtonVariants = cva(
  "rounded-full text-[var(--color-muted)] hover:bg-[var(--color-paper-3)] hover:text-[var(--color-ink)] focus-visible:text-[var(--color-ink)]",
  {
    variants: {
      size: {
        "icon-sm": "size-8 pointer-coarse:size-10",
      },
    },
    defaultVariants: {
      size: "icon-sm",
    },
  }
)

function InputGroupButton({
  className,
  type = "button",
  variant = "ghost",
  size = "icon-sm",
  ...props
}) {
  return (
    <Button
      type={type}
      variant={variant}
      size="icon"
      className={cn(inputGroupButtonVariants({ size }), className)}
      {...props}
    />
  )
}

function InputGroupText({
  className,
  ...props
}) {
  return (
    <span
      className={cn("flex items-center gap-2 text-sm text-[var(--color-muted)] [&_svg]:pointer-events-none", className)}
      {...props}
    />
  )
}

function InputGroupInput({
  className,
  ...props
}) {
  return <Input data-slot="input-group-control" className={className} {...props} />
}

function InputGroupTextarea({
  className,
  ...props
}) {
  return <Textarea data-slot="input-group-control" className={className} {...props} />
}

export {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupInput,
  InputGroupTextarea,
}
