// Ticket 97 probe: the 844×340 landscape test's wheel, repeated outside the test runner against `pnpm build && pnpm
// start -p 3100`. Run from the repo root: `node docs/review/evidence/97-landscape-wheel/probe.mjs`.
// Env: ENGINE=chromium,firefox,webkit · SCHEME=light,dark · N=20 per engine and scheme · CHANNEL=chrome (Google Chrome
// instead of Playwright's bundled Chromium) · RESIZE=1 (a 1440×900 context resized to 844×340 with setViewportSize, as
// the 1440x900-* projects did) · MEASURE=1 (the test's measurements first) · ROUTE=1 (the e2e fixtures' routing).
// results-2026-11-15.jsonl (Playwright 1.64.1's bundled browsers, made at 844×340, no RESIZE or MEASURE): lines 1–6
// one probe per engine; 7–8 two Chromium-dark probes at once (load); 9–10 Chromium with ROUTE=1. 0 failures of 200.
// results-2026-11-15-chrome.jsonl (conditions and browser version in each line): lines 1–4 Google Chrome and bundled
// Chromium with RESIZE, MEASURE and ROUTE (N=25; line 3 without RESIZE); line 5 the failing condition rerun on a later
// build; lines 6–9 Firefox and WebKit with RESIZE, MEASURE and ROUTE (N=25); lines 10–11 bundled Chromium likewise (N=50).
// Only lines 1, 2 and 5 failed. `details` keeps the first 3 failures of a line.
// probe-window.mjs: a real Chrome window resize instead (results-2026-11-15-window.jsonl).
import { createRequire } from "node:module"
const require = createRequire(process.cwd() + "/package.json")
const { chromium, firefox, webkit } = require("@playwright/test")
const BASE = "http://localhost:3100"
const N = Number(process.env.N ?? 20)
const results = []
const ENGINES = { chromium, firefox, webkit }
const pick = (process.env.ENGINE ?? "chromium,firefox,webkit").split(",")
const SCHEMES = (process.env.SCHEME ?? "light,dark").split(",")
for (const [name, engine] of Object.entries(ENGINES).filter(([n]) => pick.includes(n))) {
  const browser = await engine.launch(name === "chromium" && process.env.CHANNEL ? { channel: process.env.CHANNEL } : {})
  for (const scheme of SCHEMES) {
    let pageScrolled = 0, panelReplaced = 0, panelNotScrolled = 0, ok = 0
    const details = []
    for (let i = 0; i < N; i++) {
      // As the failing project: a 1440×900 context resized to 844×340 before the page loads (landscape.spec open()).
      const ctx = await browser.newContext({ colorScheme: scheme, viewport: process.env.RESIZE ? { width: 1440, height: 900 } : { width: 844, height: 340 } })
      if (process.env.ROUTE) {
        // As the e2e fixtures: every request through a route (no HTTP cache); street tiles answered empty.
        await ctx.route("**/e2e-tiles/**", (route) =>
          route.request().url().endsWith("/streets.json")
            ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ tilejson: "3.0.0", tiles: ["http://localhost:3100/e2e-tiles/{z}/{x}/{y}.mvt"], minzoom: 0, maxzoom: 15 }) })
            : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }))
        await ctx.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => route.abort("blockedbyclient"))
      }
      const page = await ctx.newPage()
      if (process.env.RESIZE) await page.setViewportSize({ width: 844, height: 340 })
      await page.goto(`${BASE}/explore?place=ghent`)
      await page.locator(".atlas-map[data-state='ready']").waitFor({ timeout: 20000 })
      const panel = page.locator("[data-shell-list]")
      await page.waitForFunction(() => { const el = document.querySelector("[data-shell-list]"); return el && el.scrollHeight > el.clientHeight + 50 })
      if (process.env.MEASURE) {
        // The test's measurements before the wheel (landscape.spec.ts 50-91), in the same order.
        for (const sel of ["[data-shell-list]", "[data-shell-map]", "[data-shell-search] input:not([type=hidden])", "[data-filters-trigger]", "[data-view-switch]", ".maplibregl-ctrl-group"])
          await page.locator(sel).first().boundingBox()
        await page.locator("[data-shop-card]").first().locator("[data-capabilities] > li").first().waitFor()
        await page.locator("[data-shell-search] [data-search-label]").boundingBox()
      }
      await panel.evaluate((el) => { el.__probe = 1 })
      const b = await panel.boundingBox()
      const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]
      // Watch the window scroll and any replacement of the panel during the gesture.
      await page.evaluate(() => { window.__events = []; addEventListener("scroll", () => window.__events.push(["scroll", performance.now(), scrollY]), { passive: true }) })
      await page.mouse.move(x, y)
      await page.mouse.wheel(0, 400)
      await page.waitForTimeout(600)
      const state = await page.evaluate(() => {
        const el = document.querySelector("[data-shell-list]")
        return { scrollY, panelTop: el.scrollTop, same: el.__probe === 1, events: window.__events.length,
                 overscroll: getComputedStyle(el).overscrollBehaviorY, overflow: getComputedStyle(el).overflowY,
                 docH: document.documentElement.scrollHeight, winH: innerHeight }
      })
      if (!state.same) panelReplaced++
      if (state.scrollY > 0) pageScrolled++
      if (state.panelTop === 0) panelNotScrolled++
      if (state.scrollY === 0 && state.panelTop > 0) ok++
      if (state.scrollY > 0 || state.panelTop === 0 || !state.same) details.push({ i, ...state })
      await ctx.close()
    }
    results.push({ engine: name, channel: process.env.CHANNEL ?? "bundled", resize: Boolean(process.env.RESIZE), measure: Boolean(process.env.MEASURE), route: Boolean(process.env.ROUTE), browserVersion: browser.version(), scheme, ok, pageScrolled, panelNotScrolled, panelReplaced, details: details.slice(0, 3) })
    console.log(JSON.stringify(results.at(-1)))
  }
  await browser.close()
}
