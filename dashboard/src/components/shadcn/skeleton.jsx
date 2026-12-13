import { cn } from "cn"

// shadcn's skeleton, dressed as the dashboard's: a soft sweep of light across
// a grey block, holding the shape of what is loading.
function Skeleton({
  className,
  ...props
}) {
  return (
    <span
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("skeleton block rounded-sm", className)}
      {...props}
    />
  )
}

export { Skeleton }
