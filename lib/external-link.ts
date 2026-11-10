/** A shop website becomes a link only when it is a plain public http(s) URL (FR-013). Anything else returns null. */
export function safeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      !url.hostname ||
      url.username ||
      url.password
    )
      return null
    return url.href
  } catch {
    return null
  }
}

/**
 * A plain public http(s) address on a named host: the last label is letters or punycode, so no IP literal (in any
 * notation the URL parser accepts) and no single-label name, and it is not a local or internal name. Nothing fetches
 * a shop's website yet; whatever first does must resolve the host and refuse private, loopback and link-local addresses
 * at connect time (docs/05 "SSRF via website URL", ticket 64), not here. The submissions and
 * reports tables check the same rule (migrations 0001 and 0016).
 */
export const isPublicWebsite = (raw: string) => {
  const url = safeExternalUrl(raw)
  if (!url || url.length > 2048) return false
  const host = new URL(url).hostname
  return (
    /\.(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/.test(host) &&
    !/\.(?:localhost|local|internal|lan|home|corp|arpa)$/.test(host)
  )
}
