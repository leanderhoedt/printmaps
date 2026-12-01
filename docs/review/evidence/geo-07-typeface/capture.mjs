// Draws sheet.html at the five widths, light and dark, into this folder.
// node docs/review/evidence/geo-07-typeface/capture.mjs <folder holding the candidate files named in sheet.html>
import { readFileSync } from "node:fs"
import { join, basename } from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "@playwright/test"
import sharp from "sharp"

const here = fileURLToPath(new URL(".", import.meta.url))
const app = join(here, "../../../../app")
const candidates = process.argv[2]
if (!candidates) throw new Error("Give the folder with the candidate font files.")
const file = (path) =>
  path === "/"
    ? [join(here, "sheet.html"), "text/html"]
    : path === "/tokens.css"
      ? [join(app, "tokens.css"), "text/css"]
      : path.startsWith("/app-fonts/")
        ? [join(app, "fonts", basename(path)), "font/woff2"]
        : [join(candidates, basename(path)), "font/woff2"]

const browser = await chromium.launch({ channel: "chrome" })
for (const [width, height] of [[1440, 900], [1280, 800], [768, 1024], [390, 844], [360, 780]])
  for (const colorScheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme })
    await page.route("http://sheet.local/**", (route) => {
      const [path, contentType] = file(new URL(route.request().url()).pathname)
      return route.fulfill({ contentType, body: readFileSync(path) })
    })
    await page.goto("http://sheet.local/")
    await page.evaluate(() => document.fonts.ready)
    const failed = await page.evaluate(() =>
      [...document.fonts].filter((f) => f.status === "error").map((f) => f.family),
    )
    if (failed.length) throw new Error(`Fonts failed: ${failed}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 0) throw new Error(`${width}: ${overflow}px of horizontal scroll`)
    await sharp(await page.screenshot({ fullPage: true }))
      .png({ palette: true })
      .toFile(join(here, `${width}-${colorScheme}.png`))
    console.log(`${width}-${colorScheme}.png`)
    await page.close()
  }
await browser.close()
