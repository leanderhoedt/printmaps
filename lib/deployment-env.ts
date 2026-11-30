import { isDemoMode, isLocal, isLocalHost } from "./demo-mode"

/*
 * Ticket 66 (production readiness): what a deployment's build and server refuse to start without. next.config.ts calls
 * this at build and at `next start`; a local build (local site URL) or the labelled demo skips it, as the contact
 * check does. Each problem names a variable and what is wrong, never its value. The checks are the ones a wrong value
 * would otherwise show only in production: a plain-http site, a database without TLS, a short secret, an operator-only
 * setting on a server, a disk store on a host without a lasting disk, PDF claim evidence before ticket 100, mail
 * without a provider.
 */
type Env = Record<string, string | undefined>

const LONG_SECRET = 32
const DATABASES = ["DATABASE_URL_PUBLIC", "DATABASE_URL_APP", "DATABASE_URL_AUTH"] as const

function databaseProblem(name: string, value: string | undefined) {
  if (!value) return `${name} is missing.`
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return `${name} is not a URL.`
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:")
    return `${name} must be a postgres:// URL.`
  const ssl = url.searchParams.get("sslmode")
  if (ssl !== "require" && ssl !== "verify-full") return `${name} must use TLS (sslmode=require).`
  return null
}

/** Why this environment may not run as a deployment; empty when it may (or when it is local). */
export function deploymentEnvProblems(env: Env): string[] {
  if (isDemoMode(env.DEMO_MODE) || isLocal(env.NEXT_PUBLIC_SITE_URL)) return []
  const problems: string[] = []
  const site = env.NEXT_PUBLIC_SITE_URL
  if (!site || !/^https:\/\/[^/]+$/.test(site.replace(/\/$/, "")))
    problems.push("NEXT_PUBLIC_SITE_URL must be the site's https origin.")
  for (const name of DATABASES) {
    const problem = databaseProblem(name, env[name])
    if (problem) problems.push(problem)
  }
  const users = DATABASES.map((name) => {
    try {
      return new URL(env[name] ?? "").username
    } catch {
      return env[name]
    }
  })
  if (new Set(users).size < DATABASES.length)
    problems.push(
      "DATABASE_URL_PUBLIC, DATABASE_URL_APP and DATABASE_URL_AUTH must be three different roles.",
    )
  for (const name of ["BETTER_AUTH_SECRET", "ABUSE_HMAC_SECRET", "CRON_SECRET"])
    if ((env[name] ?? "").length < LONG_SECRET)
      problems.push(`${name} must be a random value of at least ${LONG_SECRET} characters.`)
  if (Buffer.from(env.MFA_ENCRYPTION_KEY ?? "", "base64").length !== 32)
    problems.push("MFA_ENCRYPTION_KEY must be 32 random bytes, base64-encoded.")
  if (!env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || !env.TURNSTILE_SECRET_KEY)
    problems.push(
      "NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are both needed (sign-in safeguards, D-037).",
    )
  for (const name of [
    "DATABASE_URL_ADMIN",
    "DATABASE_URL_OPERATOR",
    "DATABASE_URL_LOADER",
    "ROLES_ACTOR",
    "LOCAL_INBOX_URL",
  ])
    if (env[name])
      problems.push(
        `${name} is for operators or local testing only; a deployment must not have it.`,
      )
  if (env.MEDIA_DIR && env.MEDIA_STORE !== "r2")
    problems.push(
      "MEDIA_DIR is a local disk store; a deployment uses MEDIA_STORE=r2 or no media store.",
    )
  // Ticket 66: sign-in links and notices go by mail, through the provider's SMTP over TLS (lib/mail/transport.ts).
  if (!env.SMTP_HOST || isLocalHost(env.SMTP_HOST))
    problems.push(
      "SMTP_HOST must be the mail provider's host (sign-in links and notices go by mail).",
    )
  if (env.SMTP_PORT && !/^\d{2,5}$/.test(env.SMTP_PORT))
    problems.push("SMTP_PORT must be a port number (587 for STARTTLS or 465 for TLS).")
  if (!env.SMTP_USER !== !env.SMTP_PASSWORD)
    problems.push("SMTP_USER and SMTP_PASSWORD are set together or not at all.")
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.MAIL_FROM ?? ""))
    problems.push("MAIL_FROM must be the sender's address at the site's mail domain.")
  // Ticket 64 F2: the platform's client-address header, when named, must be one header a client cannot write itself.
  if (
    env.CLIENT_IP_HEADER &&
    (!/^[a-z0-9-]+$/i.test(env.CLIENT_IP_HEADER) || /^x-forwarded-for$/i.test(env.CLIENT_IP_HEADER))
  )
    problems.push(
      "CLIENT_IP_HEADER must name the platform's own client-address header (not the forwarded-for list), or be empty.",
    )
  // D-076: a deployment takes images only until ticket 100 (a PDF normaliser in the scanner) lifts this; the
  // hand-written structural check alone is not trusted, scanner or not.
  if (env.CLAIM_PDF_EVIDENCE === "on")
    problems.push(
      "CLAIM_PDF_EVIDENCE=on is for local builds until ticket 100 (D-076); a deployment takes images only.",
    )
  for (const [name, value] of Object.entries(env))
    if (name.startsWith("NEXT_PUBLIC_") && /SECRET|PASSWORD|PRIVATE|TOKEN/.test(name) && value)
      problems.push(
        `${name}: a NEXT_PUBLIC_ variable is sent to every browser; a secret must not be one.`,
      )
  return problems
}
