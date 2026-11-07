const BASE = "http://same-site.invalid"

/**
 * A same-site path to continue to after sign-in, or the fallback. Rejects other origins and everything a browser could
 * turn into one: `//host`, `/\host`, whitespace or control characters (`/\t/host` loses the tab), and dot segments that
 * resolve to `//host` (`/.//host`). What it returns is the resolved path, so no later resolution can change it.
 */
export function safeNext(raw: unknown, fallback = "/login"): string {
  if (typeof raw !== "string" || !/^\/(?![/\\])[^\\\s\p{Cc}]*$/u.test(raw)) return fallback
  const url = new URL(raw, BASE)
  if (url.origin !== BASE || url.pathname.startsWith("//")) return fallback
  return `${url.pathname}${url.search}${url.hash}`
}
