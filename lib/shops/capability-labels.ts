// Public capability labels. Canonical wording: docs/01-PRODUCT-SPEC.md §6 (docs/brand/COPY.md §6 mirrors it).
// Never show a bare "verified" or a tick without one of these strings.
import type { Enum } from "@/lib/db/types"
import { format } from "@/lib/message-format"
import evidence from "@/messages/en/evidence.json"

export type EvidenceLevel = Enum<"evidence_level">
export type Provision = Enum<"provision">
export type CapabilityEvidence = {
  evidenceLevel: EvidenceLevel
  confirmedAt: string
  sourceName: string | null
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
// The labels and their meanings, word for word from the message catalogue.
// Its own namespace only: the result cards on /explore use these labels in the browser (lib/messages.ts).
const t = evidence
const PROVISION: Record<Provision, string> = {
  in_house: t.inHouse,
  outsourced: t.outsourced,
  unknown: t.unknown,
}
const CHECKED_BY: Record<Exclude<EvidenceLevel, "imported">, string> = {
  editor_verified: t.editorChecked,
  owner_declared: t.ownerReported,
}

/** `2026-10-12` → `12 Oct 2026` (COPY: UI dates; read in UTC so the server's time zone never shifts the day). */
export function formatDate(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`)
  return `${String(d.getUTCDate()).padStart(2, "0")} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

/** "Editor checked", "Owner reported" or "Imported from {source}". */
export function evidenceSource(c: Omit<CapabilityEvidence, "confirmedAt">): string {
  if (c.evidenceLevel !== "imported") return CHECKED_BY[c.evidenceLevel]
  // The database requires a source for imported evidence; never invent one.
  if (!c.sourceName) throw new Error("Imported evidence without a source (spec §6)")
  return format(t.importedFrom, { source: c.sourceName })
}

/** "Editor checked · 03 Sep 2026", "Owner reported · …" or "Imported from {source} · …". */
export const evidenceLabel = (c: CapabilityEvidence) =>
  `${evidenceSource(c)} · ${formatDate(c.confirmedAt)}`

export const provisionLabel = (p: Provision) => PROVISION[p]

// The meanings of spec §6 / COPY §6.
const PROVISION_TOOLTIP: Record<Provision, string> = {
  in_house: t.inHouseTooltip,
  outsourced: t.outsourcedTooltip,
  unknown: t.unknownTooltip,
}
export const provisionTooltip = (p: Provision) => PROVISION_TOOLTIP[p]

/** What an evidence label means; the editor-checked one repeats its date. */
export function evidenceTooltip(c: CapabilityEvidence): string {
  if (c.evidenceLevel === "editor_verified")
    return format(t.editorTooltip, { date: formatDate(c.confirmedAt) })
  return c.evidenceLevel === "owner_declared" ? t.ownerTooltip : t.importedTooltip
}

/** The short label for a note button: "Editor checked", "Owner reported" or "Imported". */
export const evidenceKind = (c: CapabilityEvidence) =>
  c.evidenceLevel === "imported" ? t.imported : CHECKED_BY[c.evidenceLevel]
