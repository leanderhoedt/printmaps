"use client"

import * as React from "react"
import { cn } from "cn"
import { Switch as SwitchPrimitive } from "radix-ui"

/*
 * shadcn/ui Switch (Radix, role="switch"), restyled to the brand's .switch (atlas.css): a 40×24 track with the control
 * border, a 15px ink thumb; on: ink track, paper thumb (state is shape and position, never colour alone). The focus ring
 * comes from the global :focus-visible rule; the hit area grows to 44px on every side that needs it. Inside a form it
 * submits like a checkbox (`name`, `value`). The in-house filter (ticket 13) also has a native rendering for pages
 * without JavaScript: the `switch-track` utility draws the same track.
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border-(length:--bw-control) border-ink bg-card t-fade after:absolute after:-inset-x-1 after:-inset-y-2.5 disabled:cursor-not-allowed disabled:border-dashed disabled:opacity-50 data-[state=checked]:bg-ink",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-3.75 translate-x-[3px] rounded-full bg-ink t-fade data-[state=checked]:translate-x-[19px] data-[state=checked]:bg-paper"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
