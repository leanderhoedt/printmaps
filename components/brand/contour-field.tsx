import { contourPath } from "@/lib/brand/contour"

/** The S6 contour field behind a state panel (atlas.css `.contour-field`): decorative, seeded by a slug. */
export function ContourField({ seed }: { seed: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden text-(--contour-stroke)">
      <svg
        viewBox="0 0 800 500"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        focusable="false"
        className="size-full max-w-none"
      >
        <path
          d={contourPath(seed)}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}
