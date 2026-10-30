import * as React from "react"
import { cn } from "cn"
import { ChevronDownIcon } from "lucide-react"

import { fieldControl } from "@/lib/field-control"

/*
 * shadcn/ui NativeSelect, restyled to the brand's .select (atlas.css §9). COMPONENT-STATES §2 specifies the Sort control as a
 * native <select>: size="sm" is that control (40px, hairline border, 15px/500). The default size is a form field like Input.
 * The chevron is Lucide (a generic UI glyph); the popup list is the browser's own.
 */
type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  size?: "sm" | "default"
}

function NativeSelect({ className, size = "default", ...props }: NativeSelectProps) {
  return (
    <div
      className={cn("group/native-select relative w-fit", className)}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(fieldControl({ size }), "cursor-pointer appearance-none pr-10")}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  )
}

function NativeSelectOption({ className, ...props }: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-card text-foreground", className)}
      {...props}
    />
  )
}

function NativeSelectOptGroup({ className, ...props }: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-card text-foreground", className)}
      {...props}
    />
  )
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
