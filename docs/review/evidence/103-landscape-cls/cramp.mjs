// Ticket 103: the tallest screen at which the page opens the full map (cramped), per page and width, and the shell's
// height there. Usage: node cramp.mjs <base>
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome" })
const state = async (path, w, h) => {
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.goto(base + path, { waitUntil: "load" })
  await page.waitForTimeout(1500)
  const r = await page.evaluate(() => {
    const s = document.querySelector(".results-shell")
    return { cramped: s.hasAttribute("data-cramped"), shellH: parseFloat(s.style.getPropertyValue("--shell-h")) }
  })
  await context.close()
  return r
}
for (const path of ["/explore?place=ghent", "/"])
  for (const w of [568, 667, 740, 844, 932]) {
    let lo = 250, hi = 430 // cramped at lo, not at hi (checked)
    const a = await state(path, w, lo), b = await state(path, w, hi)
    if (!a.cramped || b.cramped) { console.log(path, w, "unexpected ends", a, b); continue }
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2)
      ;(await state(path, w, mid)).cramped ? (lo = mid) : (hi = mid)
    }
    const at = await state(path, w, lo)
    console.log(`${path} w=${w}: cramped up to h=${lo} (shell ${at.shellH.toFixed(1)}), both from h=${hi}`)
  }
await browser.close()
