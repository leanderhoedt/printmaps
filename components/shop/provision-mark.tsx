import type { Provision } from "@/lib/shops/capability-labels"
import { cn } from "@/lib/utils"

/** The provision mark: filled in-house, outlined outsourced, dashed not confirmed (atlas.css .prov; never colour alone). */
export function ProvisionMark({ provision }: { provision: Provision }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-block size-3 shrink-0 rounded-full",
        provision === "in_house" && "bg-current",
        provision === "outsourced" && "border-(length:--bw-control) border-current",
        provision === "unknown" && "border-(length:--bw-control) border-dashed border-current",
      )}
    />
  )
}
