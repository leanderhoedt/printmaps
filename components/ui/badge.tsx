import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

/*
 * shadcn/ui Badge, restyled to the brand: a mono label capsule (t-label), 1px rule, never colour alone (COMPONENT-STATES
 * §3 "Moderation status badge (admin)": text plus shape). default = ink fill; outline = ink rule on the panel;
 * sage = the moderation notice's sage (Suppressed, with "Hidden from public"); muted = archived; destructive = error
 * outline (Rejected). "Stale" (dashed) arrives with the stale queue (ticket 58).
 */
const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2.5 py-0.5 whitespace-nowrap t-label [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "border-ink bg-ink text-paper",
        outline: "border-ink bg-card text-foreground",
        sage: "border-sage bg-sage text-ink",
        muted: "border-line bg-card text-muted-foreground",
        destructive: "border-destructive bg-card text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

function Badge({
  className,
  variant = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants }
