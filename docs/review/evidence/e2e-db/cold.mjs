// E2E database timeouts (docs/review/E2E-DB-TIMEOUTS-2026-11-18.md), run from the repo root: node docs/review/evidence/e2e-db/cold.mjs. Cold (fresh backend) vs warm cost of the first search, as atlas_public.
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
const require = createRequire(process.cwd() + "/package.json")
const pg = require("pg")
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]))
const url = env.DATABASE_URL_PUBLIC
const N = Number(process.env.N ?? 20)
const SEARCH = `select * from public.search_shops(place_slug => 'ghent', result_limit => 12, within_km => 15, by_name => false,
  after_distance_m => null, after_name_key => null, after_id => null, bbox => null, processes => null, products => null,
  finishings => null, regions => null, in_house => false, query_text => null, by_tier => false, after_tier => null)`
const pct = (a, p) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor((a.length * p) / 100))]
const connect = [], first = [], second = [], warm = []
for (let i = 0; i < N; i++) {
  const c = new pg.Client({ connectionString: url })
  let t = performance.now(); await c.connect(); connect.push(performance.now() - t)
  t = performance.now(); await c.query(SEARCH); first.push(performance.now() - t)
  t = performance.now(); await c.query(SEARCH); second.push(performance.now() - t)
  for (let k = 0; k < 3; k++) { t = performance.now(); await c.query(SEARCH); warm.push(performance.now() - t) }
  await c.end()
}
const s = (a) => ({ p50: +pct(a, 50).toFixed(1), p95: +pct(a, 95).toFixed(1), max: +Math.max(...a).toFixed(1) })
console.log(JSON.stringify({ n: N, load: (await import("node:os")).loadavg().map((x) => +x.toFixed(1)), connectMs: s(connect), firstSearchMs: s(first), secondSearchMs: s(second), warmSearchMs: s(warm) }))
