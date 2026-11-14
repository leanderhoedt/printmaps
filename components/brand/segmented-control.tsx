"use client"

import * as React from "react"

import { Toggle } from "@/components/ui/toggle"
import { cn } from "@/lib/utils"

/*
 * Segmented control (COMPONENT-STATES §2, e.g. "Show results as": Map | List): a group of aria-pressed buttons built from the
 * shadcn Toggle. One option is pressed, or none (the landscape split view shows both, COMPONENT-STATES §2); what pressing the
 * pressed one does is the caller's. No tablist semantics.
 * Name the group with aria-label or aria-labelledby.
 */
type Option<T extends string> = { value: T; label: React.ReactNode }

export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "onChange"> & {
  options: readonly Option<T>[]
  /** Null: none is pressed. */
  value: T | null
  onValueChange: (value: T) => void
}) {
  return (
    <div role="group" className={cn("inline-flex", className)} {...props}>
      {options.map((option) => (
        <Toggle
          key={option.value}
          variant="segment"
          pressed={value === option.value}
          onPressedChange={() => onValueChange(option.value)}
        >
          {option.label}
        </Toggle>
      ))}
    </div>
  )
}
