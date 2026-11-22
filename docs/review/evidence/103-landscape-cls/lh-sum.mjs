// Ticket 103: landscape Lighthouse reports, per tag, size and page: score, LCP, CLS, TBT (median of three), warnings.
import { readFileSync, readdirSync } from "node:fs"
const [dir] = process.argv.slice(2)
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]
for (const tag of ["before", "after"])
  for (const size of ["844x390", "667x375", "844x340", "667x325", "390x844"])
    for (const name of ["landing", "explore", "listlink"]) {
      const files = readdirSync(dir).filter((f) => f.startsWith(`${tag}-${size}-${name}-`) && f.endsWith(".json"))
      if (!files.length) continue // a series with one build only (the final tree)
      const runs = files.map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")))
      const v = (r, id) => r.audits[id]?.numericValue
      const rows = runs.map((r) => ({ perf: Math.round(r.categories.performance.score * 100), lcp: v(r, "largest-contentful-paint"), cls: v(r, "cumulative-layout-shift"), tbt: v(r, "total-blocking-time"), err: r.runtimeError?.code, warn: r.runWarnings?.length ?? 0, vp: `${r.configSettings.screenEmulation.width}x${r.configSettings.screenEmulation.height}`, time: r.fetchTime.slice(11, 19) }))
      const lcpEl = runs[0]?.audits["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node?.nodeLabel?.slice(0, 40)
      console.log(`${tag.padEnd(6)} ${size} ${name.padEnd(7)} perf ${rows.map((r) => r.perf).join("/")} (med ${med(rows.map((r) => r.perf))}) | LCP ${(med(rows.map((r) => r.lcp)) / 1000).toFixed(2)} s | CLS ${rows.map((r) => r.cls.toFixed(3)).join("/")} | TBT ${med(rows.map((r) => r.tbt)).toFixed(0)} ms | vp ${[...new Set(rows.map((r) => r.vp))]} | errors ${rows.map((r) => r.err ?? "-").join(",")} warnings ${rows.map((r) => r.warn).join(",")} | at ${rows.map((r) => r.time).join(",")} | LCP el "${lcpEl}"`)
    }
