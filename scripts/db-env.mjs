// Writes .env.local (gitignored) from the running local Supabase stack. Run after `pnpm db:start`.
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { writeFileSync } from "node:fs"

const status = JSON.parse(
  execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], { encoding: "utf8" }),
)
writeFileSync(
  ".env.local",
  [
    "# Local Supabase only. Written by `pnpm db:env`; never commit.",
    `NEXT_PUBLIC_SUPABASE_URL=${status.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${status.ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${status.SERVICE_ROLE_KEY}`,
    "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
    "# Sign-in mail goes to the local stack's Mailpit inbox (ticket 07); production needs the approved provider (DP-29).",
    `LOCAL_INBOX_URL=${status.INBUCKET_URL ?? status.MAILPIT_URL}`,
    "MAIL_FROM=atlas@localhost",
    `ABUSE_HMAC_SECRET=${randomBytes(32).toString("hex")}`,
    "# Privileged Postgres connection for `pnpm roles` (ticket 10, docs/ROLES.md). Local only: never in an app environment.",
    `ROLES_DATABASE_URL=${status.DB_URL}`,
    "# The local stack holds the labelled demo fixtures (D-035: draft taxonomy terms go live only in demo mode).",
    "DEMO_MODE=true",
    "",
  ].join("\n"),
)
console.log("Wrote .env.local for the local Supabase stack.")
