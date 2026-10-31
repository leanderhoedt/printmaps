import { cva } from "class-variance-authority"

/*
 * The shared box of every text-like control: input, native select and the Radix select trigger (atlas.css .input and
 * .select select). default = the form field (48px, 1.5px ink border); sm = the compact sort control (40px, hairline border).
 * Colours, shadows and sizes come from tokens; invalid and disabled follow COMPONENT-STATES (never colour alone).
 */
export const fieldControl = cva(
  "w-full min-w-0 rounded-md bg-card font-sans text-foreground t-fade aria-invalid:border-destructive aria-invalid:shadow-invalid disabled:cursor-not-allowed disabled:border-dashed disabled:bg-field-disabled disabled:text-muted-foreground",
  {
    variants: {
      size: {
        default:
          "h-12 border-(length:--bw-control) border-input px-3.5 text-(length:--fs-control) leading-[1.4]",
        sm: "h-10 border border-line px-3 text-(length:--fs-control-sm) leading-none font-medium hover:border-ink pointer-coarse:h-11 max-md:h-11",
      },
    },
    defaultVariants: { size: "default" },
  },
)

/** The label row a Checkbox sits in, as atlas.css .check: it wraps the box, so the whole 44px row is the target. */
export const checkboxLabel =
  "min-h-11 items-start gap-3 justify-self-start pt-2.5 text-(length:--fs-small) font-normal"
