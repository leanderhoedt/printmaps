// The two profile signals (ticket 09, spec §6, COPY §6), computed from data and shown separately: an approved owner
// claim, and how many listed capabilities an editor has checked. Neither is a badge, a percentage or stars.
import type { Enum } from "@/lib/db/types"
import { messages } from "@/lib/messages"

import { evidenceSource, type CapabilityEvidence } from "./capability-labels"

type ClaimStatus = Enum<"claim_status">

/** "Owner claimed · since {date}", only for a claim an editor approved, with its date. */
export function claimSignal(shop: { claimStatus: ClaimStatus; claimedAt: string | null }) {
  return shop.claimStatus === "approved" && shop.claimedAt ? { since: shop.claimedAt } : null
}

/** "Capabilities reviewed: {reviewed} of {listed} · {latest}"; `latest` is null when no editor has checked any. */
export function reviewSignal(capabilities: (CapabilityEvidence & { label: string })[]) {
  const checked = capabilities.filter((c) => c.evidenceLevel === "editor_verified")
  return {
    reviewed: checked.length,
    listed: capabilities.length,
    latest: checked.length
      ? checked
          .map((c) => c.confirmedAt)
          .sort()
          .at(-1)!
      : null,
    /** The names of the checked capabilities, for "{capabilities} checked against documented evidence." */
    checked: checked.map((c) => c.label),
  }
}

export type LogEntry = { date: string; kind: string; body: string }

/**
 * "Sources & freshness" (COMPONENT-STATES §4): every evidence date on the profile, newest first. Capabilities and client
 * types (ticket 62: evidence like any other, never a capability) with the same date, kind and source share an entry;
 * the approved claim is an entry of its own. Only recorded dates appear.
 */
export function evidenceLog(shop: {
  claimStatus: ClaimStatus
  claimedAt: string | null
  capabilities: (CapabilityEvidence & { label: string })[]
  clientTypes: (CapabilityEvidence & { label: string })[]
}): LogEntry[] {
  const groups = new Map<string, { date: string; kind: string; labels: string[] }>()
  for (const c of [...shop.capabilities, ...shop.clientTypes]) {
    const kind = evidenceSource(c)
    const key = `${c.confirmedAt}|${kind}`
    const group = groups.get(key) ?? { date: c.confirmedAt, kind, labels: [] }
    group.labels.push(c.label)
    groups.set(key, group)
  }
  const entries = [...groups.values()].map(({ date, kind, labels }) => ({
    date,
    kind,
    body: `${labels.join(", ")}.`,
  }))
  const claim = claimSignal(shop)
  if (claim)
    entries.push({
      date: claim.since,
      kind: messages.profile.logClaim,
      body: messages.profile.logClaimBody,
    })
  // Newest first; the sort is stable, so entries of one day keep their order.
  return entries.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}
