import type { ReactNode } from "react"

import { mapFrame } from "@/lib/surface"
import { cn } from "@/lib/utils"

// The atlas plate's frame (D-025 landing): a printed map sheet's column letters and row numbers around the map, and
// its caption below. The letters and numbers are decoration, hidden from assistive technology.
const COLUMNS = ["A", "B", "C", "D", "E", "F"]
const ROWS = ["1", "2", "3", "4", "5"]

export function PlateFrame({
  children,
  caption,
  action,
  className,
}: {
  children: ReactNode
  caption: ReactNode
  /** Beside the caption, outside it (so not part of the figure's name). */
  action?: ReactNode
  className?: string
}) {
  return (
    <figure
      data-shell-map
      className={cn(
        "plate-frame grid grid-cols-[1.5rem_minmax(0,1fr)] grid-rows-[1.5rem_minmax(0,1fr)_auto]",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="col-start-2 grid grid-cols-6 items-end pb-1 t-label text-muted-foreground"
      >
        {COLUMNS.map((c) => (
          <span key={c} className="text-center">
            {c}
          </span>
        ))}
      </div>
      <div
        aria-hidden="true"
        className="row-start-2 grid grid-rows-5 items-center pr-1 t-label text-muted-foreground"
      >
        {ROWS.map((r) => (
          <span key={r}>{r}</span>
        ))}
      </div>
      <div className={cn(mapFrame, "plate-map col-start-2 row-start-2 min-h-0")}>{children}</div>
      {action ? (
        <div className="col-start-2 row-start-3 mt-3 justify-self-end">{action}</div>
      ) : null}
      <figcaption className="col-start-2 row-start-3 mt-3 self-center t-label text-muted-foreground">
        {caption}
      </figcaption>
    </figure>
  )
}
