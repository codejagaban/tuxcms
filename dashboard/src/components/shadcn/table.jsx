import * as React from "react"
import { cn } from "cn"

// shadcn's table, dressed as the dashboard's: one flat sheet with no tinted
// heading band and no fill behind the rows, only a hairline between them.
// Cells sit 20px from the sides (12px on a phone, where every pixel of a
// row counts); rows are 56px tall and headings 44px.
function Table({
  className,
  ...props
}) {
  return (
    <div data-slot="table-container" className="relative w-full overflow-x-auto rounded-[inherit] bg-[var(--color-paper)]">
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-left text-sm text-[var(--color-neutral)]", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({
  className,
  ...props
}) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "border-b border-[var(--color-rule-2)] text-[0.8125rem] text-[var(--color-muted)] [&_tr:hover]:bg-transparent",
        className
      )}
      {...props}
    />
  )
}

function TableBody({
  className,
  ...props
}) {
  return <tbody data-slot="table-body" className={className} {...props} />
}

function TableFooter({
  className,
  ...props
}) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("border-t border-[var(--color-rule-2)] bg-[var(--color-paper-2)] font-medium", className)}
      {...props}
    />
  )
}

function TableRow({
  className,
  ...props
}) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-[var(--color-rule-2)] transition-colors duration-150 last:border-b-0 hover:bg-[var(--color-hover)]",
        className
      )}
      {...props}
    />
  )
}

function TableHead({
  className,
  ...props
}) {
  return (
    <th
      data-slot="table-head"
      className={cn("h-11 px-3 font-normal sm:px-5", className)}
      {...props}
    />
  )
}

function TableCell({
  className,
  ...props
}) {
  return (
    <td
      data-slot="table-cell"
      className={cn("h-14 px-3 py-3 sm:px-5", className)}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-[var(--color-muted)]", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
