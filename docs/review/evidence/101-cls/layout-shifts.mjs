// Ticket 101: every layout shift while a page loads, with the elements that moved and how (rounded rects), at a phone
// size, light or dark. Usage: node docs/review/evidence/101-cls/layout-shifts.mjs <url> [width] [height] [dark]
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [url, w = "412", h = "823", scheme = "light"] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome" })
const context = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true, colorScheme: scheme })
const page = await context.newPage()
await page.addInitScript(() => {
  window.__shifts = []
  const name = (n) => !n ? "?" : n.nodeType !== 1 ? `#${n.nodeName}` : `${n.tagName.toLowerCase()}${n.id ? "#" + n.id : ""}${[...n.attributes].filter(a => a.name.startsWith("data-")).map(a => `[${a.name}${a.value ? "=" + a.value : ""}]`).join("")}${n.className && typeof n.className === "string" ? "." + n.className.split(" ").slice(0, 2).join(".") : ""}`
  const r = (x) => `${Math.round(x.y)}+${Math.round(x.height)}`
  new PerformanceObserver((list) => {
    for (const e of list.getEntries())
      window.__shifts.push({ t: Math.round(e.startTime), value: +e.value.toFixed(4), input: e.hadRecentInput, sources: e.sources.map(s => `${name(s.node)} y ${r(s.previousRect)} → ${r(s.currentRect)}`) })
  }).observe({ type: "layout-shift", buffered: true })
  new PerformanceObserver((list) => { const e = list.getEntries().at(-1); window.__lcp = { t: Math.round(e.startTime), el: name(e.element), size: e.size } }).observe({ type: "largest-contentful-paint", buffered: true })
})
await page.goto(url, { waitUntil: "load" })
await page.waitForTimeout(4000)
const shifts = await page.evaluate(() => window.__shifts)
const lcp = await page.evaluate(() => window.__lcp)
console.log(`${url} ${w}x${h} ${scheme}: all shifts ${shifts.length}, sum ${shifts.reduce((a, s) => a + s.value, 0).toFixed(4)}, LCP ${JSON.stringify(lcp)}`)
for (const s of shifts) console.log(` t=${s.t} ${s.value}${s.input ? " (input)" : ""}\n   ${s.sources.join("\n   ")}`)
await browser.close()
