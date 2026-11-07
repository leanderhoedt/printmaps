"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"

// Ticket 44 (FR-033): tells /api/activity that something happened, once per change, with `sendBeacon` (no cookie,
// same origin). A "from-search" dimension becomes "search" or "direct": whether this page was reached from Explore,
// worked out here (from the previous path in this tab's memory, or the referrer on a full page load) and never sent.
type Beacon = { event: string; dimension: string }

export const sendActivity = ({ event, dimension }: Beacon) => {
  try {
    navigator.sendBeacon?.("/api/activity", JSON.stringify({ event, dimension }))
  } catch {
    // measurement never breaks the page
  }
}

// The tab's last two paths, in memory only (PathMemory, in the root layout): a client navigation keeps the referrer.
let current: string | null = null
let previous: string | null = null

/** Remembers the path before this one, for "from-search" (nothing is stored or sent). */
export function PathMemory() {
  const pathname = usePathname()
  useEffect(() => {
    if (pathname === current) return
    previous = current
    current = pathname
  }, [pathname])
  return null
}

const fromExplore = () => {
  // The layout's effect may run after this page's: then `current` is still the page before.
  const before = current === location.pathname ? previous : current
  if (before) return before.startsWith("/explore")
  try {
    const referrer = new URL(document.referrer)
    return referrer.origin === location.origin && referrer.pathname.startsWith("/explore")
  } catch {
    return false
  }
}

export function ActivityBeacon({
  events,
}: {
  events: [event: string, dimension: string | "from-search"][]
}) {
  const key = JSON.stringify(events)
  useEffect(() => {
    for (const [event, dimension] of JSON.parse(key) as [string, string][])
      sendActivity({
        event,
        dimension: dimension === "from-search" ? (fromExplore() ? "search" : "direct") : dimension,
      })
  }, [key])
  return null
}
