// Writes .env.local (gitignored) from the running local Supabase stack. Run after `pnpm db:start`.
import { execFileSync } from "node:child_process"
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
    "# The local stack holds the labelled demo fixtures (D-035: draft taxonomy terms go live only in demo mode).",
    "DEMO_MODE=true",
    "",
  ].join("\n"),
)
console.log("Wrote .env.local for the local Supabase stack.")
