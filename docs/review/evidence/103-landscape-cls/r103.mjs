// R-103: a List view chosen earlier in the tab, then a fresh Explore link. Per size and scheme: choose List on Explore,
// open a fresh link without a view (a page load), then one that names the list. Prints each load's layout-shift sum
// and the view it shows. Usage: node r103.mjs <base> [sizes, e.g. 844x390,390x844]
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base = "http://localhost:3300", sizesArg = ""] = process.argv.slice(2)
const sizes = (
  sizesArg ||
  "932x430,844x390,844x360,844x340,812x320,740x360,740x304,667x375,667x325,568x270,390x844,360x780"
)
  .split(",")
  .map((s) => s.split("x").map(Number))
const browser = await chromium.launch({ channel: "chrome" })
const state = (page) =>
  page.evaluate(() => {
    const s = document.querySelector(".results-shell")
    return `view=${s?.dataset.view ?? "-"} snap=${s?.dataset.snap ?? "-"} url=${location.search}`
  })
const sum = (page) => page.evaluate(() => window.__s.reduce((a, v) => a + v, 0))
for (const [w, h] of sizes)
  for (const scheme of ["light", "dark"]) {
    const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: scheme })
    const page = await context.newPage()
    await page.addInitScript(() => {
      window.__s = []
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__s.push(e.value) }).observe({ type: "layout-shift", buffered: true })
    })
    await page.goto(base + "/explore?place=ghent", { waitUntil: "load" })
    await page.locator("[data-view-switch]").getByRole("button", { name: "List", exact: true }).click({ timeout: 20_000 })
    await page.waitForTimeout(800)
    const chosen = await state(page)
    for (const path of ["/explore?place=ghent", "/explore?place=ghent&view=list"]) {
      await page.goto(base + path, { waitUntil: "load" })
      await page.waitForTimeout(3500)
      console.log(`${`${w}x${h}`.padEnd(8)} ${scheme.padEnd(5)} after List (${chosen.split(" url")[0]}) → ${path.padEnd(31)} sum ${(await sum(page)).toFixed(4)}  ${await state(page)}`)
    }
    await context.close()
  }
await browser.close()
