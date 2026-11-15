/*
 * Ticket 66: the monitoring adapter. Every server error and every operational signal goes out as one JSON line on
 * stderr (the hosting provider's log stream), with personal data redacted before it leaves the function: e-mail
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

/** Text with personal data and secrets replaced by labels. */
export function redact(text: string): string {
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[ip]")
    .replace(/\b(?:[0-9a-f]{1,4}:){2,7}[0-9a-f]{1,4}\b/gi, "[ip]")
    .replace(/(?:\+|00)\d[\d ()./-]{6,}\d/g, "[phone]")
    .replace(
      /\b(?:token|secret|password|signature|key|authorization)=([^&\s]+)/gi,
      (m) => `${m.split("=")[0]}=[redacted]`,
    )
    .replace(/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/g, "[credentials]")
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "[database url]")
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
  [field: string]: unknown
}

/** Reports an event: redacted, one JSON line. Never throws. */
export function report({ level = "error", ...fields }: MonitoringEvent) {
  try {
    const clean = JSON.parse(
      JSON.stringify(fields, (_, value) => (typeof value === "string" ? redact(value) : value)),
    ) as Record<string, unknown>
    console.error(JSON.stringify({ level, at: new Date().toISOString(), ...clean }))
  } catch {
    console.error(JSON.stringify({ level: "error", event: "report_failed" }))
  }
}
