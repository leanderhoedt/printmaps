/**
 * The site's public origin (NEXT_PUBLIC_SITE_URL): canonical links, Open Graph URLs and structured data all use it.
 * A missing or malformed value fails loudly rather than publishing localhost links.
 */
export function siteUrl(env: Record<string, string | undefined> = process.env): URL {
  const value = env.NEXT_PUBLIC_SITE_URL
  try {
    return new URL(value ?? "")
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL is missing or not a URL")
  }
}
