// Ticket 101: a summary of Lighthouse JSON reports: scores, LCP, CLS, TBT, the LCP element and its phases, shift culprits.
import { readFileSync, readdirSync } from "node:fs"
const [dir, tag] = process.argv.slice(2)
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
for (const name of ["landing", "explore"]) {
  const runs = readdirSync(dir).filter((f) => f.startsWith(`${tag}-${name}-`) && f.endsWith(".json")).map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")))
  const v = (r, id) => r.audits[id]?.numericValue
  const rows = runs.map((r) => ({ perf: Math.round(r.categories.performance.score * 100), a11y: Math.round(r.categories.accessibility.score * 100), lcp: v(r, "largest-contentful-paint"), cls: v(r, "cumulative-layout-shift"), tbt: v(r, "total-blocking-time"), fcp: v(r, "first-contentful-paint") }))
  console.log(`${tag} ${name}: perf ${rows.map((r) => r.perf)} | LCP ${rows.map((r) => (r.lcp / 1000).toFixed(2))} s | CLS ${rows.map((r) => r.cls.toFixed(3))} | TBT ${rows.map((r) => Math.round(r.tbt))} ms | FCP ${rows.map((r) => (r.fcp / 1000).toFixed(2))} | median perf ${med(rows.map((r) => r.perf))}, LCP ${(med(rows.map((r) => r.lcp)) / 1000).toFixed(2)} s, CLS ${med(rows.map((r) => r.cls)).toFixed(3)}`)
  const r = runs[0]
  const lcpEl = r.audits["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node
  console.log(`  LCP element: ${lcpEl?.selector} "${(lcpEl?.nodeLabel ?? "").slice(0, 60)}"`)
  const phases = r.audits["largest-contentful-paint-element"]?.details?.items?.[1]?.items
  if (phases) console.log(`  LCP phases: ${phases.map((p) => `${p.phase} ${Math.round(p.timing)}ms`).join(", ")}`)
  const shifts = r.audits["layout-shifts"]?.details?.items ?? []
  for (const s of shifts.slice(0, 4)) console.log(`  shift ${s.score?.toFixed(3)}: ${s.node?.selector} ${(s.subItems?.items ?? []).map((c) => c.extra?.value ?? c.cause).join("; ")}`)
}
