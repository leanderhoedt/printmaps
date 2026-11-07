"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Toggle as TogglePrimitive } from "radix-ui"

/*
 * shadcn/ui Toggle (Radix): a button with aria-pressed. Restyled to the brand. `segment` is one half of the segmented control
 * (COMPONENT-STATES §2: a pair of aria-pressed buttons, not a tablist): ink border, panel fill, pressed = ink fill with a paper
 * label; `chip` is a filter value (ticket 13). Segments are joined, so a focused one is raised and given a page-coloured halo (--e-halo): the 3px --focus ring then
 * always sits on the page colour, never on a neighbouring ink-filled segment.
 */
const toggleVariants = cva(
  "group/toggle inline-flex items-center justify-center gap-1.5 font-sans font-semibold whitespace-nowrap text-foreground t-fade select-none disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
  {
    variants: {
      variant: {
        default: "rounded-md hover:bg-accent aria-pressed:bg-accent",
        outline:
          "rounded-md border border-line bg-card hover:border-ink hover:bg-accent aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper",
        // A filter value (atlas.css .chip, COMPONENT-STATES §2 "Filter chip"): capsule, hairline; pressed = ink fill,
        // paper label and a tick.
        chip: "gap-2 rounded-full border border-line bg-card font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-paper",
        segment:
          "relative border border-ink bg-card first:rounded-s-md last:rounded-e-md not-first:-ms-px hover:bg-accent aria-pressed:bg-ink aria-pressed:text-paper focus-visible:z-10 focus-visible:shadow-halo",
      },
      size: {
        default: "min-h-11 min-w-11 px-4.5 text-(length:--fs-control-sm)",
        sm: "min-h-10 min-w-10 px-3.5 text-(length:--fs-control-sm) pointer-coarse:min-h-11 max-md:min-h-11",
        // atlas.css .chip: 36px and the small text, 44px on phones and coarse pointers.
        chip: "min-h-9 px-3.5 text-(length:--fs-small) pointer-coarse:min-h-11 max-md:min-h-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Toggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: React.ComponentProps<typeof TogglePrimitive.Root> & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
