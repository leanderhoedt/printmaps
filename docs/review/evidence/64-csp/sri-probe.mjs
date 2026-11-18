import { createRequire } from "node:module"
const require = createRequire(process.cwd() + "/package.json")
const { chromium } = require("@playwright/test")
const browser = await chromium.launch({ channel: "chrome" })
const ctx = await browser.newContext()
await ctx.route((u) => !["localhost", "127.0.0.1"].includes(u.hostname), (r) => r.abort())
await ctx.route("**/e2e-tiles/**", (r) => r.request().url().endsWith("streets.json")
  ? r.fulfill({ contentType: "application/json", body: JSON.stringify({ tilejson: "3.0.0", tiles: ["http://localhost:3200/e2e-tiles/{z}/{x}/{y}.mvt"], minzoom: 0, maxzoom: 15 }) })
  : r.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }))
const page = await ctx.newPage()
const out = []
await page.exposeBinding("__v", (_, t) => out.push(t))
await page.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => window.__v(`${e.effectiveDirective} ${e.blockedURI} ${e.sample?.slice(0, 40) ?? ""}`)))
for (const path of ["/", "/explore?place=ghent"]) {
  const res = await page.goto(`http://localhost:3200${path}`)
  const csp = res.headers()["content-security-policy"]
  await page.waitForTimeout(3000)
  const integrity = await page.evaluate(() => [...document.scripts].filter((s) => s.src).map((s) => Boolean(s.integrity)))
  const inline = await page.evaluate(() => [...document.scripts].filter((s) => !s.src).length)
  const hydrated = await page.evaluate(() => Boolean(document.querySelector("[data-state='ready']")) )
  console.log(JSON.stringify({ path, scriptSrc: csp?.match(/script-src[^;]*/)?.[0], externalWithIntegrity: `${integrity.filter(Boolean).length}/${integrity.length}`, inlineScripts: inline, mapReady: hydrated, violations: out.length, sample: out.slice(0, 3) }))
  out.length = 0
}
await browser.close()
