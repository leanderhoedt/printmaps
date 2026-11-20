// Ticket 103: every layout shift while a page loads in landscape, with the elements that moved, and the shell's final
// state, light and dark. Options: "inset" emulates a notched phone's bottom safe area (--inset-b 21px, before the first
// paint), "noribbon" removes the demo ribbon before the first paint (the production chrome: the header only).
// Usage: node land.mjs <base> [verbose] [sizes, e.g. 844x390,844x340] [paths, separated by |] [inset,noribbon]
import { createRequire } from "node:module"
const { chromium } = createRequire(new URL("../../../../package.json", import.meta.url))("@playwright/test")
const [base = "http://localhost:3300", verbose = "", sizesArg = "", pagesArg = "", optsArg = ""] = process.argv.slice(2)
const sizes = (sizesArg || "844x390,844x340,740x360,667x375,932x430").split(",").map((s) => s.split("x").map(Number))
const pages = (pagesArg || "/|/explore?place=ghent").split("|")
const opts = new Set(optsArg.split(",").filter(Boolean))
const browser = await chromium.launch({ channel: "chrome" })
const rows = []
for (const path of pages)
  for (const [w, h] of sizes)
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: scheme })
      const page = await context.newPage()
      await page.addInitScript(
        ([inset, noribbon]) => {
          new MutationObserver((_, observer) => {
            if (!document.documentElement) return
            if (inset) document.documentElement.style.setProperty("--inset-b", "21px")
            // The production chrome (no demo ribbon: only demo builds have one), from the first paint. Removing the
            // element or stripping it from the HTML is not the same: the page's own data puts it back on hydration.
            if (noribbon)
              document.documentElement.append(
                Object.assign(document.createElement("style"), {
                  textContent: "[data-demo-ribbon]{display:none!important}:root{--ribbon-h:0px!important}",
                }),
              )
            if (document.documentElement) observer.disconnect()
          }).observe(document, { childList: true, subtree: true })
          window.__shifts = []
          const name = (n) => !n ? "?" : n.nodeType !== 1 ? `#${n.nodeName}` : `${n.tagName.toLowerCase()}${[...n.attributes].filter((a) => a.name.startsWith("data-") && !a.name.startsWith("data-slot")).map((a) => `[${a.name}]`).join("")}${n.className && typeof n.className === "string" ? "." + n.className.split(" ").slice(0, 2).join(".") : ""}`
          const r = (x) => `${Math.round(x.x)},${Math.round(x.y)} ${Math.round(x.width)}x${Math.round(x.height)}`
          new PerformanceObserver((list) => {
            for (const e of list.getEntries())
              window.__shifts.push({ t: Math.round(e.startTime), value: +e.value.toFixed(4), sources: e.sources.map((s) => `${name(s.node)} ${r(s.previousRect)} → ${r(s.currentRect)}`) })
          }).observe({ type: "layout-shift", buffered: true })
        },
        [opts.has("inset"), opts.has("noribbon")],
      )
      await page.goto(base + path, { waitUntil: "load" })
      await page.waitForTimeout(3500)
      const shifts = await page.evaluate(() => window.__shifts)
      const state = await page.evaluate(() => {
        const s = document.querySelector(".results-shell")
        return s ? `view=${s.dataset.view} cramped=${s.hasAttribute("data-cramped")} chrome=${Math.round(document.querySelector(".results-shell").getBoundingClientRect().top)}px` : "no shell"
      })
      const sum = shifts.reduce((a, s) => a + s.value, 0)
      rows.push(`${path.padEnd(36)} ${`${w}x${h}`.padEnd(8)} ${scheme.padEnd(5)} ${[...opts].join("+").padEnd(14)} sum ${sum.toFixed(4)} (${shifts.length})  ${state}`)
      if (verbose) for (const s of shifts) rows.push(`   t=${s.t} ${s.value}\n     ${s.sources.join("\n     ")}`)
      await context.close()
    }
console.log(rows.join("\n"))
await browser.close()
