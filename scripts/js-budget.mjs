// First-load JavaScript budget for every page route (ticket 02; docs/06 "Initial HTML/JS should remain small").
// Run after `pnpm build`. Next.js lists each page route's first-load chunks in .next/diagnostics/route-bundle-stats.json
// (route handlers and metadata routes load no client JavaScript and are not in it); the size is the gzip size of those
// files. Fails when a route exceeds its baseline in docs/review/js-budget.json by more than the tolerance, or has no
// baseline yet. `pnpm budget --update` records a baseline for each route that has none and keeps the others, so it
// cannot absorb a regression; `pnpm budget --update-all` rewrites every baseline. Do either only when a ticket adds a
// route or first-load JavaScript on purpose, and say why in the lane log. Recheck the stats file on a Next.js major.
import { readFileSync, writeFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

const BASELINE = "docs/review/js-budget.json"
const json = (file) => JSON.parse(readFileSync(file, "utf8"))
const measured = Object.fromEntries(
  json(".next/diagnostics/route-bundle-stats.json").map(({ route, firstLoadChunkPaths }) => [
    route,
    firstLoadChunkPaths.reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0),
  ]),
)
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`
const { tolerance, routes } = json(BASELINE)

if (process.argv.includes("--update") || process.argv.includes("--update-all")) {
  const next = process.argv.includes("--update-all") ? measured : { ...measured, ...routes }
  writeFileSync(BASELINE, `${JSON.stringify({ tolerance, routes: next }, null, 2)}\n`)
  console.log(`Wrote ${BASELINE}:`, next)
  process.exit(0)
}

let failed = false
for (const [route, bytes] of Object.entries(measured)) {
  const baseline = routes[route]
  const limit = Math.round((baseline ?? 0) * (1 + tolerance))
  const ok = baseline !== undefined && bytes <= limit
  failed ||= !ok
  console.log(
    baseline === undefined
      ? `FAIL ${route}: ${kb(bytes)} gzip, no baseline (a new route: record it with --update)`
      : `${ok ? "ok  " : "FAIL"} ${route}: ${kb(bytes)} gzip (baseline ${kb(baseline)}, limit ${kb(limit)})`,
  )
}
for (const route of Object.keys(routes).filter((r) => !(r in measured)))
  console.log(
    `note: ${route} is in the baseline but not built any more; remove it with --update-all`,
  )
process.exit(failed ? 1 : 0)
