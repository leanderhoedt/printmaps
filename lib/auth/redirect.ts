/**
 * A same-site path to continue to after sign-in, or the fallback. Rejects other origins and everything a browser could
 * turn into one: `//host`, `/\host`, and whitespace or control characters (`/\t/host` loses the tab).
 */
export function safeNext(raw: unknown, fallback = "/login"): string {
  return typeof raw === "string" && /^\/(?![/\\])[^\\\s\p{Cc}]*$/u.test(raw) ? raw : fallback
}
