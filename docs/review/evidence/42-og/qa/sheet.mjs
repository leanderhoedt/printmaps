// Browser-rendered thumbnail QA (ticket 42, owner 2026-11-18), run from the repo root with the PNGs from OG_EVIDENCE: each PNG as a chat card (full image, 360 wide), a 1:1 centre crop (315 and 140 px, as
// Reddit/Facebook square crops do) and a feed thumbnail (140×74). Usage: node sheet.mjs <out.png> <label=png>...
import { createRequire } from "node:module"
import { readFileSync } from "node:fs"
const require = createRequire(process.cwd() + "/package.json")
const { chromium } = require("@playwright/test")
const [out, ...items] = process.argv.slice(2)
const rows = items.map((it) => {
  const [label, file] = it.split("=")
  const src = `data:image/png;base64,${readFileSync(file).toString("base64")}`
  const crop = (size) =>
    `<div style="width:${size}px;height:${size}px;overflow:hidden;position:relative;flex-shrink:0">
       <img src="${src}" style="position:absolute;height:${size}px;left:${-((size * 1200) / 630 - size) / 2}px"></div>`
  return `<tr><th>${label}</th><td><img src="${src}" style="width:360px"></td><td>${crop(315)}</td><td>${crop(140)}</td>
          <td><img src="${src}" style="width:140px"></td></tr>`
}).join("")
const html = `<!doctype html><meta charset=utf-8><style>body{font:14px system-ui;margin:16px;background:#fff}
td,th{vertical-align:top;padding:8px;text-align:left}th{width:140px}</style>
<table><tr><th></th><th>Chat card (360 wide)</th><th>1:1 crop, 315 px</th><th>1:1 crop, 140 px</th><th>Feed thumb, 140 wide</th></tr>${rows}</table>`
const browser = await chromium.launch({ channel: "chrome" })
const page = await browser.newPage({ viewport: { width: 1200, height: 400 }, deviceScaleFactor: 1 })
await page.setContent(html)
await page.waitForFunction(() => [...document.images].every((i) => i.complete))
await page.screenshot({ path: out, fullPage: true })
console.log("wrote", out, "with", (await browser.version()))
await browser.close()
