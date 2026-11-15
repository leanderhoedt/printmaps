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
  const browser = await engine.launch()
  for (const scheme of SCHEMES) {
    let pageScrolled = 0, panelReplaced = 0, panelNotScrolled = 0, ok = 0
    const details = []
    for (let i = 0; i < N; i++) {
      const ctx = await browser.newContext({ colorScheme: scheme, viewport: { width: 844, height: 340 } })
      if (process.env.ROUTE) {
        // As the e2e fixtures: every request through a route (no HTTP cache); street tiles answered empty.
        await ctx.route("**/e2e-tiles/**", (route) =>
          route.request().url().endsWith("/streets.json")
            ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ tilejson: "3.0.0", tiles: ["http://localhost:3100/e2e-tiles/{z}/{x}/{y}.mvt"], minzoom: 0, maxzoom: 15 }) })
            : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }))
        await ctx.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => route.abort("blockedbyclient"))
      }
      const page = await ctx.newPage()
      await page.goto(`${BASE}/explore?place=ghent`)
      await page.locator(".atlas-map[data-state='ready']").waitFor({ timeout: 20000 })
      const panel = page.locator("[data-shell-list]")
      await page.waitForFunction(() => { const el = document.querySelector("[data-shell-list]"); return el && el.scrollHeight > el.clientHeight + 50 })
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
    results.push({ engine: name, scheme, ok, pageScrolled, panelNotScrolled, panelReplaced, details: details.slice(0, 3) })
    console.log(JSON.stringify(results.at(-1)))
  }
  await browser.close()
}
