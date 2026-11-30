import { describe, expect, it } from "vitest"

import { deploymentEnvProblems } from "../../lib/deployment-env"

// Ticket 66 ("a production build fails for each missing or invalid required variable"): a valid deployment environment
// passes; each variable missing or wrong yields a problem that names it and never shows its value.
const db = (role: string) =>
  `postgresql://${role}:pw@ep-x.eu-central-1.aws.neon.tech/atlas?sslmode=require`
const VALID = {
  NEXT_PUBLIC_SITE_URL: "https://atlas.example.org",
  DATABASE_URL_PUBLIC: db("atlas_public"),
  DATABASE_URL_APP: db("atlas_app"),
  DATABASE_URL_AUTH: db("atlas_auth"),
  BETTER_AUTH_SECRET: "b".repeat(40),
  ABUSE_HMAC_SECRET: "a".repeat(40),
  CRON_SECRET: "c".repeat(40),
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAA",
  TURNSTILE_SECRET_KEY: "0x4BBB",
  SMTP_HOST: "smtp.provider.example",
  SMTP_PORT: "587",
  SMTP_USER: "atlas",
  SMTP_PASSWORD: "provider-password-123",
  MAIL_FROM: "atlas@example.org",
}

describe("deploymentEnvProblems", () => {
  it("passes a complete deployment environment, and any local one", () => {
    expect(deploymentEnvProblems(VALID)).toEqual([])
    // A provider that needs no SMTP login (an allow-listed relay), on the default port.
    expect(
      deploymentEnvProblems({
        ...VALID,
        SMTP_USER: undefined,
        SMTP_PASSWORD: undefined,
        SMTP_PORT: undefined,
      }),
    ).toEqual([])
    expect(deploymentEnvProblems({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toEqual([])
    // PDF claim evidence stays possible locally (the scanner profile), never in a deployment (below).
    expect(
      deploymentEnvProblems({
        NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
        CLAIM_PDF_EVIDENCE: "on",
      }),
    ).toEqual([])
  })

  it("names each missing or invalid variable, and never its value", () => {
    const cases: [Record<string, string | undefined>, string][] = [
      [{ NEXT_PUBLIC_SITE_URL: "http://atlas.example.org" }, "NEXT_PUBLIC_SITE_URL"],
      [{ DATABASE_URL_APP: undefined }, "DATABASE_URL_APP"],
      [
        { DATABASE_URL_PUBLIC: db("atlas_public").replace("?sslmode=require", "") },
        "DATABASE_URL_PUBLIC",
      ],
      [{ DATABASE_URL_AUTH: db("atlas_app") }, "three different roles"],
      [{ BETTER_AUTH_SECRET: "short-secret-value" }, "BETTER_AUTH_SECRET"],
      [{ ABUSE_HMAC_SECRET: "" }, "ABUSE_HMAC_SECRET"],
      [{ CRON_SECRET: undefined }, "CRON_SECRET"],
      [{ MFA_ENCRYPTION_KEY: "not-32-bytes" }, "MFA_ENCRYPTION_KEY"],
      [{ TURNSTILE_SECRET_KEY: undefined }, "TURNSTILE_SECRET_KEY"],
      [{ DATABASE_URL_ADMIN: db("postgres") }, "DATABASE_URL_ADMIN"],
      // The operator's role grants and revokes staff roles: never the running app's (staging, 2026-11-22).
      [{ DATABASE_URL_OPERATOR: db("atlas_operator") }, "DATABASE_URL_OPERATOR"],
      // Geo-expansion ticket 04: the gazetteer loader writes places; never the running app's.
      [{ DATABASE_URL_LOADER: db("gazetteer_loader") }, "DATABASE_URL_LOADER"],
      [{ ROLES_ACTOR: "someone" }, "ROLES_ACTOR"],
      [{ MEDIA_DIR: "/tmp/media" }, "MEDIA_DIR"],
      [{ CLAIM_PDF_EVIDENCE: "on" }, "ticket 100"],
      [{ CLAIM_PDF_EVIDENCE: "on", CLAMD_URL: "tcp://scanner.internal:3310" }, "ticket 100"],
      [{ NEXT_PUBLIC_API_SECRET: "leaked-value-123" }, "NEXT_PUBLIC_API_SECRET"],
      // Ticket 66: sign-in links and notices go by mail, through a provider over TLS.
      [{ SMTP_HOST: undefined }, "SMTP_HOST"],
      [{ SMTP_HOST: "127.0.0.1" }, "SMTP_HOST"],
      [{ MAIL_FROM: undefined }, "MAIL_FROM"],
      [{ MAIL_FROM: "not-an-address" }, "MAIL_FROM"],
      [{ SMTP_PORT: "smtp" }, "SMTP_PORT"],
      [{ SMTP_PASSWORD: undefined }, "SMTP_USER and SMTP_PASSWORD"],
      [{ CLIENT_IP_HEADER: "x-forwarded-for" }, "CLIENT_IP_HEADER"],
      [{ CLIENT_IP_HEADER: "bad header name" }, "CLIENT_IP_HEADER"],
    ]
    for (const [change, named] of cases) {
      const problems = deploymentEnvProblems({ ...VALID, ...change })
      expect(problems.join(" "), named).toContain(named)
      for (const value of Object.values(change))
        if (value && value.length > 8) expect(problems.join(" ")).not.toContain(value)
    }
  })
})
