"use client"

import * as React from "react"
import { cn } from "cn"
import { Checkbox as CheckboxPrimitive } from "radix-ui"
import { CheckIcon } from "lucide-react"

/*
 * shadcn/ui Checkbox, restyled to the brand's .check (atlas.css §16): a 24px box with the control border and the marker
 * radius; checked = ink fill with a paper tick. The focus ring comes from the global :focus-visible rule; invalid adds
 * the error border, disabled a dashed one (never colour alone). A 44px touch target comes from the label it sits in
 * (`checkboxLabel`, lib/field-control.ts).
 */
function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-sm border-(length:--bw-control) border-input bg-card t-fade aria-invalid:border-destructive disabled:cursor-not-allowed disabled:border-dashed data-[state=checked]:border-ink data-[state=checked]:bg-ink data-[state=checked]:text-paper",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center"
      >
        <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
