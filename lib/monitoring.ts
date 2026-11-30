/*
 * Ticket 66: the monitoring adapter. Every server error Next.js captures (instrumentation.ts) and every operational event
 * of the server goes out through it as one JSON line on stderr (the hosting provider's log stream), with personal data
 * redacted before it leaves the function: e-mail
 * addresses, phone numbers, IP addresses, tokens and secrets in text, the query string of any path (it can hold a
 * search or a rounded position), and every request header but a short allow-list. No monitoring service is chosen yet
 * (an owner decision, docs/operations/LAUNCH-CHECKLIST.md): a provider's client would be called here, after redaction.
 */
const KEEP_HEADERS = new Set([
  "user-agent",
  "accept",
  "content-type",
  "content-length",
  "x-vercel-id",
])

/**
 * Text with personal data and secrets replaced by labels: e-mail addresses, IPv4 and IPv6 addresses, international
 * (`+32 …`, `0032 …`) and national (`09 123 45 67`, `020 7946 0000`, `(212) 555-0100`, `621 123 456`) phone numbers, JWTs, bearer and basic
 * credentials, `…token=`, `…secret=`, `…password=`, `…key=` values, database URLs, and query strings. Not attempted:
 * people's names and postal addresses in free text (no reliable pattern); keep them out of messages at the source.
 */
export function redact(text: string): string {
  return (
    text
      .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[database url]")
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
      .replace(/\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]+/g, "[jwt]")
      .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g, "[credentials]")
      .replace(
        /([A-Za-z_-]*(?:token|secret|password|signature|key|authorization)[A-Za-z_-]*)=([^&\s"']+)/gi,
        "$1=[redacted]",
      )
      .replace(/(\/[^\s?"']*)\?[^\s"']+/g, "$1?[query]")
      .replace(/(?<![\w.:])(?:\d{1,3}\.){3}\d{1,3}(?![\w.])/g, "[ip]")
      // IPv6: a "::" form, or eight groups; never a time (19:16:42) or an id.
      .replace(
        /(?<![\w:])(?:[0-9a-f]{1,4}:){1,7}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,6})?(?![\w:])/gi,
        "[ip]",
      )
      .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])/gi, "[ip]")
      .replace(/(?<![\w+-])(?:\+|00)\d[\d ()./-]{6,}\d(?![\w-])/g, "[phone]")
      // National forms (geo-expansion ticket 06): Belgium's (0471 12 34 56, 09/123.45.67); four-digit groups
      // (020 7946 0000, 06 1234 5678, 010 123 4567); 06-12345678; from the trunk 0 without separators (0471123456);
      // NANP and 3-3-4 groups ((212) 555-0100, 1-212-555-0100, 333 123 4567); Luxembourg's 621 123 456 and
      // 26 12 34 56. Dates (30 11 2026), lists (10 20 30), grouped figures (12 345 678), times and ids stay.
      .replace(
        /(?<![\w-])(?:0[1-9]\d{0,2}(?:[ ./]\d{2,3}){2,3}|0[1-9]\d{0,3} \d{3,4} ?\d{3,4}|0[1-9]\d{0,2}[ -]\d{6,8}|0[1-9]\d{7,9}|(?:1[-. ])?(?:\(\d{3}\) ?|\d{3}[-. ])\d{3}[-. ]\d{4}|6\d{2} \d{3} \d{3}|[2-9]\d(?: \d{2}){3})(?![\w-])/g,
        "[phone]",
      )
  )
}

/** A path without its query string (`/explore?q=…` → `/explore?[query]`). */
export const redactPath = (path: string) => {
  const at = path.indexOf("?")
  return at < 0 ? redact(path) : `${redact(path.slice(0, at))}?[query]`
}

/** The headers worth keeping for a report: a short allow-list, values redacted. */
export function redactHeaders(headers: Record<string, string | string[] | undefined>) {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([name]) => KEEP_HEADERS.has(name.toLowerCase()))
      .map(([name, value]) => [name, redact(String(value))]),
  )
}

export type MonitoringEvent = {
  /** What happened, as a short stable name: "request_error", "store_unavailable", "mail_failed", … */
  event: string
  level?: "error" | "warning"
  /** A caught error: only its name, its code and a coarse kind are reported, never its message. */
  error?: unknown
  [field: string]: unknown
}

/**
 * What may leave about a caught error: its class name, its code (a Postgres SQLSTATE or a Node code), and whether it
 * was a timeout or a lost connection. Never the message: a database message can echo a value (a postal code, a
 * coordinate, a name) that redact() does not catch.
 */
export function errorFields(error: unknown) {
  const { name, code } = (error ?? {}) as { name?: unknown; code?: unknown }
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : ""
  const kind = /timeout|timed out/i.test(message)
    ? "timeout"
    : /terminated|ECONNREFUSED|ECONNRESET|connect/i.test(message)
      ? "connection"
      : "other"
  return {
    errorName: typeof name === "string" ? name : "unknown",
    errorCode: typeof code === "string" || typeof code === "number" ? String(code) : null,
    errorKind: kind,
    // Owner 2026-11-19 section 12: a database timeout says which it was, from pg's own messages: no free connection in
    // the pool within 2 s ("pool": the pool full), a new connection not opened in 2 s ("connect": the database or the
    // network slow to answer), or a statement cut off at 2 s ("statement"). db_slow adds the pool's counts.
    ...(kind === "timeout" && { timeoutStage: timeoutStage(message) }),
  }
}

const timeoutStage = (message: string) =>
  /timeout exceeded when trying to connect/i.test(message)
    ? "pool"
    : /connection timeout/i.test(message)
      ? "connect"
      : /statement timeout|query read timeout/i.test(message)
        ? "statement"
        : undefined

/** Reports an event: redacted, one JSON line. Never throws. */
export function report({ level = "error", error, ...rest }: MonitoringEvent) {
  try {
    const fields = error === undefined ? rest : { ...rest, ...errorFields(error) }
    const clean = JSON.parse(
      JSON.stringify(fields, (_, value) => (typeof value === "string" ? redact(value) : value)),
    ) as Record<string, unknown>
    console.error(JSON.stringify({ level, at: new Date().toISOString(), ...clean }))
  } catch {
    console.error(JSON.stringify({ level: "error", event: "report_failed" }))
  }
}
