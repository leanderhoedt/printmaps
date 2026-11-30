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
/** A field's error line under its control (COMPONENT-STATES §5), linked by aria-describedby. */
export const fieldError = "text-(length:--fs-small) font-medium text-destructive"

export const checkboxLabel =
  "min-h-11 items-start gap-3 justify-self-start pt-2.5 text-(length:--fs-small) font-normal"

/*
 * A filter value (atlas.css .chip, COMPONENT-STATES §2 "Filter chip"): a label around a visually hidden native
 * checkbox, so filters work as a GET form without JavaScript (ticket 13). Off: panel and hairline capsule; on: ink fill,
 * paper label and a tick (never colour alone); the focus ring shows on the capsule. 44px on phones and coarse pointers.
 */
const chipShape =
  "inline-flex min-h-9 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-(length:--fs-small) font-medium t-fade hover:border-ink pointer-coarse:min-h-11 max-md:min-h-11"
export const facetChip = `${chipShape} cursor-pointer select-none has-checked:border-ink has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus`
/**
 * The same chip as a link (the landing's popular processes, ticket 23): unpressed, it leads into Explore. As the current
 * choice (`aria-current="page"`, the admin country filter, geo-expansion ticket 08) it is on: ink fill and paper label,
 * and its caller adds the tick.
 */
export const chipLink = `${chipShape} text-foreground no-underline aria-[current=page]:border-ink aria-[current=page]:bg-ink aria-[current=page]:text-paper`
