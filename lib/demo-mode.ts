// Demo mode: the labelled demo fixtures, the demo ribbon and, on sign-in, the offline stand-in for the bot check
// (D-037). Local and test only. No imports: next.config.ts and the scripts load this file directly.

export const isDemoMode = (value: string | undefined) => value === "true"

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"]

/** The host a URL targets, or null if it has none or a `host` parameter could redirect it (pg honours one). */
export const targetHost = (url: string | undefined) => {
  try {
    const parsed = new URL(url ?? "")
    return parsed.searchParams.has("host") ? null : parsed.hostname
  } catch {
    return null
  }
}

export const isLocal = (url: string | undefined) => LOCAL_HOSTS.includes(targetHost(url) ?? "")

/** Whether a bare host name is this machine: localhost, any 127.x loopback address, or ::1, in any case or form. */
export const isLocalHost = (host: string) =>
  /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?|\[?::ffff:127(\.\d{1,3}){3}\]?)$/i.test(host.trim())

/**
 * Why this environment may not build or run in demo mode, or null (ticket 06, FR-050). Demo mode needs a local site and
 * a local database, so demo data and the skipped bot check can never reach a public deployment.
 */
export function demoModeProblem(env: Record<string, string | undefined>): string | null {
  if (!isDemoMode(env.DEMO_MODE)) return null
  const remote = [
    "NEXT_PUBLIC_SITE_URL",
    "DATABASE_URL_PUBLIC",
    "DATABASE_URL_APP",
    "DATABASE_URL_AUTH",
  ].filter((name) => !isLocal(env[name]))
  return remote.length
    ? `DEMO_MODE=true builds and runs only with a local site and database, but ${remote.join(" and ")} ${remote.length > 1 ? "are" : "is"} not local. Unset DEMO_MODE for any deployment.`
    : null
}

/**
 * Ticket 65 (ADR-0006: "until 65 retires it"): the component catalogue at /design-system is served only by a local
 * build (the e2e suite and development check it there); any deployment answers 404.
 */
export const designSystemServed = (siteUrl: string | undefined) => isLocal(siteUrl)
