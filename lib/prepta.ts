import { safeExternalUrl } from "@/lib/external-link"

/**
 * The static referral parameters every PREPTA link carries, each placement with its own campaign (FR-033, COPY §4, D-036):
 * never user, search or shop data.
 */
export const PREPTA_UTM = {
  utm_source: "print-shop-atlas",
  utm_medium: "referral",
  utm_campaign: "maker-credit",
} as const

/**
 * A PREPTA link, or null: PREPTA stays plain text until an https URL is configured (D-008). Any query string in the
 * configured URL is dropped, so the link carries only the documented parameters: the maker credit's campaign, or the
 * owner panel's (ticket 56). `path` puts the link on another page of the same origin (the panel's checker, D-055).
 */
export function preptaHref(
  configured: string | undefined,
  campaign: "maker-credit" | "owner-panel" = "maker-credit",
  path?: string,
): string | null {
  const href = safeExternalUrl(configured)
  if (!href?.startsWith("https:")) return null
  const url = new URL(href)
  // A page on the configured PREPTA origin (the owner panel's free checker, D-055), never another site.
  if (path) url.pathname = path
  url.search = ""
  url.hash = ""
  for (const [key, value] of Object.entries({ ...PREPTA_UTM, utm_campaign: campaign }))
    url.searchParams.set(key, value)
  return url.href
}

/**
 * The owner dashboard's PREPTA resource panel (ticket 56, FR-031, COPY §9), or null: only with a configured https URL
 * and the owner's approved product claim, never one without the other.
 */
export type PreptaResource = { href: string; text: string }

export function preptaPanel(
  configured: string | undefined,
  claim: { text: string; approved: boolean; path?: string } | null,
): PreptaResource | null {
  const href = preptaHref(configured, "owner-panel", claim?.path)
  return href && claim?.approved ? { href, text: claim.text } : null
}
