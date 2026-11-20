// Ticket 103 edge cases at a landscape size: without JavaScript (the plain layout stays), a client navigation into
// Explore (the panel), and layout shifts for a list link and pages with a notice band. Usage: node edges.mjs <base>
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome" })
const layout = (page) => page.evaluate(() => {
  const s = document.querySelector(".results-shell")
  const search = document.querySelector("[data-shell-search]")
  const cs = s && getComputedStyle(s)
  return s ? `shell cols=${cs.gridTemplateColumns} h=${Math.round(s.getBoundingClientRect().height)} search=${getComputedStyle(search).position} land=${s.hasAttribute("data-land")} view=${s.dataset.view}` : "no shell"
})
const shifts = async (path, w = 844, h = 390) => {
  const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.addInitScript(() => { window.__s = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__s.push({ v: +e.value.toFixed(4), src: e.sources.map((s) => `${s.node?.nodeName}${s.node?.getAttribute?.("data-notice-band") !== null && s.node?.getAttribute ? "[notice]" : ""} ${Math.round(s.previousRect.y)}→${Math.round(s.currentRect.y)}`) }) }).observe({ type: "layout-shift", buffered: true }) })
  await page.goto(base + path, { waitUntil: "load" })
  await page.waitForTimeout(3000)
  const s = await page.evaluate(() => window.__s)
  console.log(`${path} ${w}x${h}: sum ${s.reduce((a, x) => a + x.v, 0).toFixed(4)} ${JSON.stringify(s)} | ${await layout(page)}`)
  await context.close()
}
// 1. Without JavaScript.
for (const path of ["/", "/explore?place=ghent"]) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto(base + path)
  console.log(`no JS ${path}: ${await layout(page)} noscriptStyle=${await page.evaluate(() => !!document.querySelector("main noscript > style"))}`)
  await context.close()
}
// 2. A client navigation from the landing into Explore.
{
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.goto(base + "/explore?place=ghent", { waitUntil: "load" })
  await page.waitForTimeout(1500)
  await page.goto(base + "/about", { waitUntil: "load" })
  await page.locator("a[href^='/explore']").first().click()
  await page.waitForURL(/\/explore/)
  await page.waitForTimeout(2500)
  console.log(`client nav about → ${new URL(page.url()).pathname}${new URL(page.url()).search}: ${await layout(page)} noscriptStyle=${await page.evaluate(() => !!document.querySelector("main noscript > style"))}`)
  await context.close()
}
// 3. Layout shifts: a list link, notices.
await shifts("/explore?place=ghent&view=list")
await shifts("/explore?q=ghent")
await shifts("/explore?place=ghent&colour=blue")
await shifts("/explore?place=nowhere-at-all")
await shifts("/explore?place=ghent&view=list", 667, 325)
await browser.close()
