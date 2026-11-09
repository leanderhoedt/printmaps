// The street-map evidence (ticket 22): the map region of Explore around Ghent's centre at about z12, z14 and z16, 1440
// and 390 wide, light and dark, against real street tiles. Run against a production build with
// NEXT_PUBLIC_MAP_TILES_URL pointing at a local `pmtiles serve` (docs/operations/MAP-TILES.md), served on :3100:
//   node docs/review/evidence/22-basemap/shots.mjs
import { chromium } from "@playwright/test"

const OUT = new URL(".", import.meta.url).pathname
const CENTRE = [3.725, 51.054]
// Box widths in degrees of longitude that frame those zooms on each map (the phone's map is narrower).
const WIDE = { 12: 0.16, 14: 0.04, 16: 0.01 }
const PHONE = { 12: 0.05, 14: 0.0125, 16: 0.003 }

const browser = await chromium.launch({ channel: "chrome" })
const errors = new Set()
for (const scheme of ["light", "dark"])
  for (const [width, height, phone] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: scheme,
      isMobile: phone,
      hasTouch: phone,
    })
    page.on("pageerror", (e) => errors.add(e.message))
    page.on("console", (m) => m.type() === "error" && errors.add(m.text().slice(0, 160)))
    for (const [zoom, span] of Object.entries(phone ? PHONE : WIDE)) {
      const box = [
        CENTRE[0] - span / 2,
        CENTRE[1] - span / 4,
        CENTRE[0] + span / 2,
        CENTRE[1] + span / 4,
      ].map((v) => v.toFixed(3))
      await page.goto(`http://localhost:3100/explore?place=ghent&bbox=${box}${phone ? "&view=map" : ""}`)
      await page.locator('.atlas-map[data-state="ready"]').waitFor({ timeout: 30_000 })
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(800)
      await page
        .getByRole("region", { name: "Map of these results" })
        .screenshot({ path: `${OUT}ghent-z${zoom}-${width}-${scheme}.png` })
    }
    await page.close()
  }
await browser.close()
console.log(errors.size ? `Errors: ${[...errors].join(" | ")}` : "No page errors.")
