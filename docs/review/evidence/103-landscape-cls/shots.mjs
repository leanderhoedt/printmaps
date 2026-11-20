// Ticket 103: the page at its first paint (the app's scripts held back) and once it has run and its map is ready.
// Usage: node shots.mjs <base> <tag> <outdir> <path> <WxH> <light|dark> [loaded-only]
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base, tag, out, path, size, scheme, loadedOnly] = process.argv.slice(2)
const [w, h] = size.split("x").map(Number)
const name = `${tag}-${path === "/" ? "landing" : "explore"}-${size}-${scheme}`
const browser = await chromium.launch({ channel: "chrome" })
const context = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, colorScheme: scheme })
const page = await context.newPage()
let release = () => {}
const gate = new Promise((r) => (release = r))
if (!loadedOnly) await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => { await gate; await route.continue() })
await page.goto(base + path, { waitUntil: "domcontentloaded" })
if (!loadedOnly) {
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/${name}-1-first-paint.png` })
  release()
}
await page.locator(".atlas-map[data-state=ready]").waitFor({ timeout: 15000 })
await page.waitForTimeout(800)
await page.screenshot({ path: `${out}/${name}-2-loaded.png` })
await browser.close()
console.log("saved", name)
