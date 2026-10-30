"use client"

import * as React from "react"

import { SegmentedControl } from "@/components/brand/segmented-control"

/* Client island: the view switch keeps its own state here. In the product it also updates ?view= in the URL. */
export function SegmentedDemo() {
  const [view, setView] = React.useState<"map" | "list">("map")

  return (
    <div className="grid content-start gap-2">
      <p id="ds-view-label" className="t-label text-muted-foreground">
        Show results as
      </p>
      <SegmentedControl
        aria-labelledby="ds-view-label"
        value={view}
        onValueChange={setView}
        options={[
          { value: "map", label: "Map" },
          { value: "list", label: "List" },
        ]}
      />
      <p className="t-caption" role="status">
        Showing the {view}.
      </p>
    </div>
  )
}
