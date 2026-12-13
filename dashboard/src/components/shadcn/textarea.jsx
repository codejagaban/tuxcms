import * as React from "react"
import { cn } from "cn"

// shadcn's textarea, dressed as the dashboard's field: the shared
// field-control look its inputs wear, taller and with rounder corners, and a
// field marked invalid gets a red edge.
function Textarea({
  className,
  ...props
}) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-control aria-invalid:border-[var(--color-danger)]",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
