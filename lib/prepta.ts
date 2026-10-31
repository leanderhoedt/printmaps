import { safeExternalUrl } from "@/lib/external-link"

/** The static referral parameters every PREPTA link carries (FR-033, COPY §4, D-036): never user, search or shop data. */
export const PREPTA_UTM = {
  utm_source: "print-shop-atlas",
  utm_medium: "referral",
  utm_campaign: "maker-credit",
} as const

/**
 * The PREPTA link for the maker credit, or null: PREPTA stays plain text until an https URL is configured (D-008).
 * Any query string in the configured URL is dropped, so the link carries only the documented parameters.
 */
export function preptaHref(configured: string | undefined): string | null {
  const href = safeExternalUrl(configured)
  if (!href?.startsWith("https:")) return null
  const url = new URL(href)
  url.search = ""
  url.hash = ""
  for (const [key, value] of Object.entries(PREPTA_UTM)) url.searchParams.set(key, value)
  return url.href
}
