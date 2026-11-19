// Ticket 101: the layout at first paint (scripts held back until a frame is painted) and after the page runs.
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [url, w = "412", h = "823"] = process.argv.slice(2)
const browser = await chromium.launch({ channel: "chrome" })
const context = await browser.newContext({ viewport: { width: +w, height: +h }, isMobile: true, hasTouch: true })
const page = await context.newPage()
// Hold every script chunk of the app until released: the page paints its server HTML first.
let release; const gate = new Promise((r) => (release = r))
await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => { await gate; await route.continue() })
const snap = () => page.evaluate(() => {
  const q = (s) => document.querySelector(s)
  const box = (el) => el ? `${Math.round(el.getBoundingClientRect().top)}+${Math.round(el.getBoundingClientRect().height)}` : "-"
  const shell = q(".results-shell")
  const main = q("main")
  const kids = main ? [...main.children].filter(c => getComputedStyle(c).display !== "none").map(c => `${c.tagName.toLowerCase()}${c.id ? "#" + c.id : ""}${[...c.attributes].filter(a => a.name.startsWith("data-")).map(a => `[${a.name}]`).join("")} ${box(c)}`) : []
  return { shell: box(shell), sheet: box(q("[data-sheet]")), head: box(q("[data-shell-head]")), firstCard: box(q("[data-shop-card]")), h1: box(q("h1")),
    vars: shell ? ["--shell-h", "--sheet-h", "--sheet-half"].map(v => `${v}=${shell.style.getPropertyValue(v) || "unset"}`).join(" ") : "", snapAttr: shell?.dataset.snap, main: kids.join(" | ") }
})
await page.goto(url, { waitUntil: "domcontentloaded" })
await page.waitForTimeout(800)
console.log("before scripts:", JSON.stringify(await snap(), null, 1))
release()
await page.waitForTimeout(3500)
console.log("after:", JSON.stringify(await snap(), null, 1))
await browser.close()
