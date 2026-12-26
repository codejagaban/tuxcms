import * as React from "react"
import { cn } from "cn"

// shadcn's card, dressed as the dashboard's work surface: a tinted panel with
// a self-coloured edge. A header strip, a body and a grey footer, each padded
// 20px from the sides, the same as the rest of the dashboard.
function Card({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card"
      className={cn("work-surface", className)}
      {...props}
    />
  )
}

function CardHeader({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-header"
      className={cn("border-b border-[var(--color-rule-2)] px-5 py-4", className)}
      {...props}
    />
  )
}

function CardTitle({
  className,
  ...props
}) {
  return (
    <h3
      data-slot="card-title"
      className={cn("text-base font-semibold tracking-[-0.01em] text-[var(--color-ink)]", className)}
      {...props}
    />
  )
}

function CardDescription({
  className,
  ...props
}) {
  return (
    <p
      data-slot="card-description"
      className={cn("text-[0.8125rem] leading-5 text-[var(--color-muted)]", className)}
      {...props}
    />
  )
}

function CardAction({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-action"
      className={cn("ml-auto shrink-0", className)}
      {...props}
    />
  )
}

function CardContent({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-5 py-4", className)}
      {...props}
    />
  )
}

function CardFooter({
  className,
  ...props
}) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "rounded-b-md border-t border-[var(--color-rule-2)] bg-[var(--color-paper-2)] px-5 py-3",
        className
      )}
      {...props}
    />
  )
}

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
