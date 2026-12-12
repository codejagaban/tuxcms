import { cn } from "cn"
import { CircleNotch as SpinnerIcon } from "@/lib/icons"

function Spinner({
  className,
  ...props
}) {
  return (
    <SpinnerIcon data-slot="spinner" role="status" aria-label="Loading" className={cn("size-4 animate-spin", className)} {...props} />
  )
}

export { Spinner }
