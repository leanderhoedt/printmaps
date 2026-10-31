import * as React from "react"
import { cn } from "cn"

import { fieldControl } from "@/lib/field-control"

/*
 * shadcn/ui Textarea, restyled to the brand's .textarea (atlas.css §16) through the shared field box: the input's
 * border, fill and states, at least 120px tall and resizable vertically.
 */
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldControl(),
        "h-auto min-h-30 resize-y py-3 placeholder:text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
