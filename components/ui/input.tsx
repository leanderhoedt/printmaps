import * as React from "react"
import { cn } from "cn"

/*
 * shadcn/ui Input, restyled to the brand's .input (atlas.css §16): 48px, 1.5px ink border, panel fill, 16px text.
 * Invalid = error border plus an inner 1px error line; disabled = dashed border, muted text (never colour alone).
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-md border-[1.5px] border-input bg-card px-3.5 py-3 font-sans text-base leading-[1.4] text-foreground transition-colors duration-120 ease-atlas file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground aria-invalid:border-destructive aria-invalid:shadow-[inset_0_0_0_1px_var(--destructive)] disabled:cursor-not-allowed disabled:border-dashed disabled:bg-[color-mix(in_srgb,var(--ink)_5%,var(--panel))] disabled:text-muted-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Input }
