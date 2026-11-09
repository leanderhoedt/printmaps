"use client"

import { usePathname } from "next/navigation"
import { useEffect } from "react"

import type { ActivityPair } from "@/lib/activity-events"

// Ticket 44 (FR-033): tells /api/activity that something happened, with `sendBeacon` (no cookie, same origin). Each
// beacon belongs to a scope (Explore, a profile) and a context that never leaves the tab (the searched place, the
// profile's slug): a pair is sent once per context, so changing a filter does not count the search again, and Back or
// Forward to a page kept alive does not count it twice. "Reached from a search" is worked out here too, from the
// previous path in this tab's memory or the referrer on a full page load, and never sent.

export const sendActivity = ([event, dimension]: ActivityPair) => {
  try {
    navigator.sendBeacon?.("/api/activity", JSON.stringify({ event, dimension }))
  } catch {
    // measurement never breaks the page
  }
}

// The tab's last two paths, in memory only (ActivityTracker, in the root layout): a client navigation keeps the
// referrer.
let current: string | null = null
let previous: string | null = null

/**
 * In the root layout: remembers the path before this one, for "reached from a search" (nothing is stored or sent), and
 * counts clicks on any link marked `data-activity` (a shop's website: "card", "map", "list" or "profile") or
 * `data-export` (a share image download) or `data-prepta` (the owner panel's PREPTA link), with one listener for the whole page, so the links stay server-rendered.
 */
export function ActivityTracker() {
  const pathname = usePathname()
  useEffect(() => {
    if (pathname === current) return
    previous = current
    current = pathname
  }, [pathname])
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null
      const from = target?.closest?.("a[data-activity]")?.getAttribute("data-activity")
      if (from) sendActivity(["external_shop_click", from] as ActivityPair)
      if (target?.closest?.("a[data-export]")) sendActivity(["social_export_created", ""])
      if (target?.closest?.("a[data-prepta]")) sendActivity(["prepta_resource_opened", ""]) // ticket 56
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [])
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

/** What each scope last sent, in this tab: its context and the pairs sent for it. */
const sent = new Map<string, { context: string; pairs: Set<string> }>()

function send(scope: string, context: string, pairs: ActivityPair[]) {
  const last = sent.get(scope)
  const seen = last && last.context === context ? last.pairs : new Set<string>()
  for (const pair of pairs) {
    const key = pair.join(":")
    if (seen.has(key)) continue
    seen.add(key)
    sendActivity(pair)
  }
  sent.set(scope, { context, pairs: seen })
}

/** Counts these pairs once for this scope and context. */
export function ActivityBeacon({
  scope,
  context,
  events,
}: {
  scope: string
  context: string
  events: ActivityPair[]
}) {
  const key = JSON.stringify(events)
  useEffect(() => send(scope, context, JSON.parse(key) as ActivityPair[]), [scope, context, key])
  return null
}

/** A profile opened, from a search or not, once per profile in a row. */
export function ProfileOpened({ slug }: { slug: string }) {
  useEffect(
    () => send("profile", slug, [["profile_opened", fromExplore() ? "search" : "direct"]]),
    [slug],
  )
  return null
}
