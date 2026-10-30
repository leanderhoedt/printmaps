// Supabase security advisor on the local database (ADR-0007 security review). Prints every finding, INFO included, and
// fails on any WARN or ERROR that is not an evaluated exception below. A new exception needs its rationale in
// docs/review/ADR-0007-SECURITY-REVIEW.md ("Supabase advisor, finding by finding") and a review.
import { execFileSync } from "node:child_process"

const EXCEPTIONS = {
  security_definer_view_public_public_shops:
    "owner-rights projection, owned by projection_reader (no BYPASSRLS; ADR-0007 amendment)",
  security_definer_view_public_public_shop_capabilities:
    "owner-rights projection, owned by projection_reader (no BYPASSRLS; ADR-0007 amendment)",
}

const args = ["exec", "supabase", "db", "advisors", "--local", "--type", "security"]
const output = execFileSync("pnpm", [...args, "--level", "info", "--output-format", "json"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "inherit"],
})
const { results } = JSON.parse(output)
let failed = false
for (const { level, cacheKey, detail } of results) {
  const exception = EXCEPTIONS[cacheKey]
  const fails = !exception && level !== "INFO"
  failed ||= fails
  console.log(
    `${fails ? "FAIL" : "ok  "} ${level} ${detail}${exception ? ` (exception: ${exception})` : ""}`,
  )
}
for (const key of Object.keys(EXCEPTIONS).filter((k) => !results.some((r) => r.cacheKey === k))) {
  console.log(`note: exception ${key} no longer occurs; remove it`)
}
console.log(
  failed
    ? "Security advisor: unexpected WARN or ERROR."
    : "Security advisor: no unexpected findings.",
)
process.exit(failed ? 1 : 0)
