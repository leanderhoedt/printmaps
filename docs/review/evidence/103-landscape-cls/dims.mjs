// Ticket 103: what the page measures in landscape once it runs, per size: the shell's top, the header and what else
// sits above it, the panel's top, the view it chose (cramped or not). Usage: node dims.mjs <base> <path> <WxH,...>
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base, path, sizesArg] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome" })
for (const [w, h] of sizesArg.split(",").map((s) => s.split("x").map(Number))) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.goto(base + path, { waitUntil: "load" })
  await page.waitForTimeout(2500)
  console.log(`${w}x${h}`, JSON.stringify(await page.evaluate(() => {
    const s = document.querySelector(".results-shell")
    const main = s.closest("main")
    const top = (el) => (el ? Math.round(el.getBoundingClientRect().top) : null)
    const ht = (el) => (el ? Math.round(el.getBoundingClientRect().height) : null)
    const above = [...document.body.children].filter((c) => c.getBoundingClientRect().bottom <= s.getBoundingClientRect().top + 1 && c.getBoundingClientRect().height > 0).map((c) => `${c.tagName.toLowerCase()}.${String(c.className).split(" ")[0]} ${ht(c)}`)
    return { view: s.dataset.view, cramped: s.hasAttribute("data-cramped"), shellTop: top(s), shellH: s.style.getPropertyValue("--shell-h"), panelTop: main.style.getPropertyValue("--panel-top"), bandTop: main.style.getPropertyValue("--band-top"), headH: ht(s.querySelector("[data-shell-head]")), card: ht(s.querySelector("[data-shop-card]")), above }
  })))
  await context.close()
}
await browser.close()
