// Ticket 97: a real window resize (CDP Browser.setWindowBounds, no DevTools metrics override), Google Chrome, as a user
// who resizes the window. AFTER=1 resizes after the page loaded (else before goto, as the test). PAIR=1 alternates, run by
// run on the same build and load, a real window resize ("window") with Playwright's setViewportSize on a page made at
// 1440×900 ("override", the failing path), and the colour scheme; N runs per mode.
// results-2026-11-15-window.jsonl: lines 1–4 window mode from an earlier version of this probe without the measurements
// and routing (light and dark; before and after load; N=25), lines
// 5–6 with the measurements and routing (N=25), lines 7–8 PAIR=1 N=100 (every failure in `details`).
import { createRequire } from "node:module"
const require = createRequire(process.cwd() + "/package.json")
const { chromium } = require("@playwright/test")
const N = Number(process.env.N ?? 25)
const browser = await chromium.launch({ channel: "chrome", args: ["--window-size=1440,900"] })
const SCHEMES = (process.env.SCHEME ?? "light,dark").split(",")
const MODES = process.env.PAIR ? ["override", "window"] : ["window"]
const runs = process.env.PAIR
  ? Array.from({ length: N * 2 }, (_, k) => ({ mode: MODES[k % 2], scheme: SCHEMES[Math.floor(k / 2) % SCHEMES.length] }))
  : SCHEMES.flatMap((scheme) => Array.from({ length: N }, () => ({ mode: "window", scheme })))
const tally = {}
for (const [i, { mode, scheme }] of runs.entries()) {
  const key = process.env.PAIR ? mode : scheme
  const t = (tally[key] ??= { mode, scheme: process.env.PAIR ? SCHEMES.join(",") : scheme, ok: 0, fail: 0, sizes: new Set(), details: [] })
  {
    const ctx = await browser.newContext({ colorScheme: scheme, viewport: mode === "override" ? { width: 1440, height: 900 } : null })
    // As probe.mjs ROUTE=1: the e2e fixtures' routing.
    await ctx.route("**/e2e-tiles/**", (route) =>
      route.request().url().endsWith("/streets.json")
        ? route.fulfill({ contentType: "application/json", body: JSON.stringify({ tilejson: "3.0.0", tiles: ["http://localhost:3100/e2e-tiles/{z}/{x}/{y}.mvt"], minzoom: 0, maxzoom: 15 }) })
        : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }))
    await ctx.route((url) => !["localhost", "127.0.0.1"].includes(url.hostname), (route) => route.abort("blockedbyclient"))
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    const { windowId } = await cdp.send("Browser.getWindowForTarget")
    const resize = async () => {
      if (mode === "override") return page.setViewportSize({ width: 844, height: 340 })
      await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: 844, height: 340 } })
      // Window bounds may include frame: grow until the inner size is 844×340.
      const inner = await page.evaluate(() => [innerWidth, innerHeight])
      if (inner[0] !== 844 || inner[1] !== 340)
        await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: 844 + 844 - inner[0], height: 340 + 340 - inner[1] } })
    }
    if (!process.env.AFTER) await resize()
    await page.goto("http://localhost:3100/explore?place=ghent")
    if (process.env.AFTER) await resize()
    await page.locator(".atlas-map[data-state='ready']").waitFor({ timeout: 20000 })
    await page.waitForFunction(() => { const el = document.querySelector("[data-shell-list]"); return el && el.scrollHeight > el.clientHeight + 50 })
    const panel = page.locator("[data-shell-list]")
    // As probe.mjs MEASURE=1: the test's measurements first.
    for (const sel of ["[data-shell-list]", "[data-shell-map]", "[data-shell-search] input:not([type=hidden])", "[data-filters-trigger]", "[data-view-switch]", ".maplibregl-ctrl-group"])
      await page.locator(sel).first().boundingBox()
    await page.locator("[data-shop-card]").first().locator("[data-capabilities] > li").first().waitFor()
    await page.locator("[data-shell-search] [data-search-label]").boundingBox()
    const b = await panel.boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.wheel(0, 400)
    await page.waitForTimeout(600)
    const st = await page.evaluate(() => ({ scrollY, top: document.querySelector("[data-shell-list]").scrollTop, w: innerWidth, h: innerHeight, land: document.querySelector(".results-shell")?.hasAttribute("data-land") }))
    t.sizes.add(`${st.w}x${st.h}`)
    if (st.scrollY === 0 && st.top > 0) t.ok++; else { t.fail++; t.details.push({ i, scheme, ...st }) }
    await ctx.close()
  }
}
for (const t of Object.values(tally))
  console.log(JSON.stringify({ channel: "chrome", browserVersion: browser.version(), mode: t.mode, realWindowResize: t.mode === "window", pair: Boolean(process.env.PAIR), measure: true, route: true, after: Boolean(process.env.AFTER), scheme: t.scheme, n: t.ok + t.fail, ok: t.ok, fail: t.fail, sizes: [...t.sizes], details: t.details }))
await browser.close()
