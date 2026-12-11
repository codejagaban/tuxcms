import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

// shadcn's input, dressed as the dashboard's field: it takes the shared
// field-control look (also worn by its textareas and dropdowns), and a field
// marked invalid gets a red edge.
function Input({ className, type, ...props }) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "field-control aria-invalid:border-[var(--color-danger)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
