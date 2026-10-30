import * as React from "react"
import { cn } from "cn"

import { fieldControl } from "@/lib/field-control"

/*
 * shadcn/ui Input, restyled to the brand's .input (atlas.css §16) through the shared field box (lib/field-control.ts):
 * 48px, 1.5px ink border, panel fill, 16px text. Invalid = error border plus an inner 1px error line;
 * disabled = dashed border and muted text (never colour alone).
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        fieldControl(),
        "py-3 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-(length:--fs-small) file:font-medium file:text-foreground placeholder:text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export { Input }
