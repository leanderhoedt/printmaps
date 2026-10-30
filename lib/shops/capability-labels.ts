// Public capability labels. Canonical wording: docs/01-PRODUCT-SPEC.md §6 (docs/brand/COPY.md §6 mirrors it).
// Never show a bare "verified" or a tick without one of these strings.
import type { Database } from "@/lib/db/types"

export type EvidenceLevel = Database["public"]["Enums"]["evidence_level"]
export type Provision = Database["public"]["Enums"]["provision"]
export type CapabilityEvidence = {
  evidenceLevel: EvidenceLevel
  confirmedAt: string
  sourceName: string | null
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
const PROVISION: Record<Provision, string> = {
  in_house: "In-house",
  outsourced: "Outsourced",
  unknown: "Not confirmed",
}
const CHECKED_BY: Record<Exclude<EvidenceLevel, "imported">, string> = {
  editor_verified: "Editor checked",
  owner_declared: "Owner reported",
}

/** `2026-10-12` → `12 Oct 2026` (COPY: UI dates; read in UTC so the server's time zone never shifts the day). */
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** "Editor checked · 03 Sep 2026", "Owner reported · …" or "Imported from {source} · …". */
export function evidenceLabel(c: CapabilityEvidence): string {
  if (c.evidenceLevel !== "imported")
    return `${CHECKED_BY[c.evidenceLevel]} · ${formatDate(c.confirmedAt)}`
  // The database requires a source for imported evidence; never invent one.
  if (!c.sourceName) throw new Error("Imported evidence without a source (spec §6)")
  return `Imported from ${c.sourceName} · ${formatDate(c.confirmedAt)}`
}

export const provisionLabel = (p: Provision) => PROVISION[p]
