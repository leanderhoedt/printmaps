"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"

/*
 * COMPONENT-STATES "Universal rules": a disabled control is aria-disabled="true" with visible reason text and 40% opacity.
 * It stays focusable so the reason can be read, and activation is blocked: the counter below must stay at 0.
 */
export function DisabledDemo() {
  const [activations, setActivations] = React.useState(0)

  return (
    <div className="grid content-start gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          aria-disabled="true"
          aria-describedby="ds-disabled-reason"
          onClick={() => setActivations((n) => n + 1)}
        >
          Search the atlas
        </Button>
        <p id="ds-disabled-reason" className="t-caption">
          Demo reason: enter a city, shop or specialty first.
        </p>
      </div>
      <p className="t-caption">
        Activations: <span data-testid="activations">{activations}</span>
      </p>
    </div>
  )
}
