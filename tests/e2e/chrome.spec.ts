import type { Locator, TestInfo } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, isPhone, JOURNEY, once, settle } from "./helpers"

// Ticket 04: header, phone menu, footer with the maker credit, skip link, favicons and the demo ribbon on every page
// (COMPONENT-STATES §6, COPY §2 and §4, LOGO-SPEC §4). TEST-SEAMS J8: the maker credit on home and in the footer.
// The live navigation lists only routes that exist (About so far; Methodology and Corrections in the footer). The owner
// button and a phone menu with several links are exercised in the chrome preview on /design-system, which renders the
// same SiteHeader.
const PAGES = ["/", "/design-system", "/shops/demo-print-house-01", "/shops/no-such-shop"]
const CREDIT =
  "Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation."
// CHROME_EVIDENCE=1 also writes screenshots to docs/review/evidence/04-site-chrome/ (docs/06 evidence).
const evidence = (info: TestInfo, name: string) =>
  process.env.CHROME_EVIDENCE === "1"
    ? `docs/review/evidence/04-site-chrome/${name}-${info.project.name}.png`
    : undefined
/** The colour a token resolves to on this page, for comparing with computed styles. */
const tokenColour = (locator: Locator, token: string) =>
  locator.evaluate((el, t) => {
    const probe = el.ownerDocument.createElement("span")
    probe.style.color = `var(${t})`
    el.ownerDocument.body.append(probe)
    const colour = getComputedStyle(probe).color
    probe.remove()
    return colour
  }, token)

test(
  "every page shows the demo ribbon, the lockup and the maker credit",
  JOURNEY,
  async ({ page }, info) => {
    for (const path of PAGES) {
      await page.goto(path)
      await expect(page.getByRole("complementary", { name: "Demo notice" }), path).toHaveText(
        "Illustrative · demo data",
      )
      const home = page.getByRole("banner").getByRole("link", { name: "Print Shop Atlas, home" })
      await expect(home, path).toHaveAttribute("href", "/")
      const footer = page.getByRole("contentinfo")
      await expect(footer, path).toContainText(CREDIT)
      // No NEXT_PUBLIC_PREPTA_URL in the test build, so PREPTA stays plain text (COPY §4); the link: unit tests.
      await expect(footer.getByRole("link", { name: /PREPTA/ }), path).toHaveCount(0)
    }
    const shot = evidence(info, "profile")
    if (shot) {
      await page.goto("/shops/demo-print-house-01")
      await page.screenshot({ path: shot, fullPage: true })
    }
  },
)

test(
  "the skip link comes first and moves focus past the chrome",
  JOURNEY,
  async ({ page, browserName }) => {
    await page.goto("/shops/demo-print-house-01")
    const next = browserName === "webkit" ? "Alt+Tab" : "Tab" // Safari reaches links with Option+Tab
    await page.keyboard.press(next)
    const skip = page.getByRole("link", { name: "Skip to main content" })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    // DESIGN-TOKENS §4: the focus ring is 3px.
    expect(await skip.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth))).toBe(3)
    await page.keyboard.press("Enter")
    await page.keyboard.press(next)
    expect(await page.evaluate(() => !!document.activeElement?.closest("main"))).toBe(true)
  },
)

test("no chrome link points at a route that does not exist", async ({ page, request }, info) => {
  once(info)
  const hrefs = new Set<string>()
  for (const path of PAGES) {
    await page.goto(path)
    const links = await page
      .locator("header a[href], footer a[href]")
      .evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")!))
    for (const href of links) if (href.startsWith("/")) hrefs.add(href.split("#")[0]!)
  }
  expect(hrefs.size).toBeGreaterThan(1) // at least the lockup and the preview links
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200)
})

test("favicons are wired as LOGO-SPEC §4 specifies", async ({ page, request }, info) => {
  once(info)
  await page.goto("/")
  const icons = await page
    .locator('head link[rel="icon"], head link[rel="apple-touch-icon"]')
    .evaluateAll((links) =>
      links.map((l) => [
        l.getAttribute("rel"),
        l.getAttribute("href"),
        l.getAttribute("type"),
        l.getAttribute("sizes"),
      ]),
    )
  expect(icons).toEqual([
    ["icon", "/brand/favicon.svg", "image/svg+xml", null],
    ["icon", "/brand/psa-favicon-tile-32.png", "image/png", "32x32"],
    ["icon", "/brand/psa-favicon-tile-16.png", "image/png", "16x16"],
    ["apple-touch-icon", "/brand/psa-app-icon-180.png", null, null],
  ])
  for (const [, href, type] of icons) {
    const res = await request.get(href!)
    expect(res.status(), href!).toBe(200)
    expect(res.headers()["content-type"], href!).toContain(type ?? "image/png")
  }
})

test.describe("navigation in the chrome preview (/design-system)", () => {
  test("desktop: links and the owner button in the header, the current route underlined in vermilion ink", async ({
    page,
  }, info) => {
    test.skip(isPhone(info), "phones use the menu")
    await page.goto("/design-system")
    const preview = page.getByTestId("chrome-preview")
    const nav = preview.getByRole("navigation", { name: "Preview navigation" })
    await expect(nav.getByRole("link")).toHaveText([
      "Print Shop Atlas",
      "Demo Print House 01",
      "Design system",
    ])
    const current = nav.getByRole("link", { name: "Design system" })
    await expect(current).toHaveAttribute("aria-current", "page")
    const line = await current.evaluate((el) => {
      const s = getComputedStyle(el)
      return {
        line: s.textDecorationLine,
        thickness: s.textDecorationThickness,
        colour: s.textDecorationColor,
      }
    })
    expect(line).toEqual({
      line: "underline",
      thickness: "2px",
      colour: await tokenColour(current, "--vermillion-ink"),
    })
    expect(await current.evaluate((el) => getComputedStyle(el).fontSize)).toBe("15px") // atlas.css .site-nav a
    await expect(preview.getByRole("link", { name: "For shop owners" })).toBeVisible()
    await expect(preview.getByRole("button", { name: "Menu" })).toBeHidden()
  })

  test(
    "phones: Menu opens a full-height sheet with the links and the owner button, Escape closes it and returns focus",
    JOURNEY,
    async ({ page }, info) => {
      test.skip(!isPhone(info), "desktop shows the links inline")
      await page.goto("/design-system")
      const menu = page.getByTestId("chrome-preview").getByRole("button", { name: "Menu" })
      await expect(menu).toBeVisible()
      // Measured once laid out: the header's Suspense fallback swaps for the same markup late on a busy machine, so the
      // button can be replaced right after it shows (a 20x CPU-throttled probe saw 4 such swaps per load).
      await expect
        .poll(async () => (await menu.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(44)
      const sheet = page.getByRole("dialog", { name: "Menu" })
      // A click before hydration does nothing, so click until the sheet opens.
      await expect(async () => {
        await menu.click()
        await expect(sheet).toBeVisible({ timeout: 1_000 })
      }).toPass()
      await settle(page)
      await expect(
        sheet.getByRole("navigation", { name: "Preview navigation" }).getByRole("link"),
      ).toHaveText(["Print Shop Atlas", "Demo Print House 01", "Design system", "For shop owners"])
      await expect(sheet.getByRole("button", { name: "Close menu" })).toBeVisible()
      expect((await sheet.boundingBox())!.height).toBe(page.viewportSize()!.height)
      const shot = evidence(info, "menu")
      if (shot) await page.screenshot({ path: shot })
      await expectAccessible(page, '[data-slot="sheet-content"]')
      await page.keyboard.press("Escape")
      await expect(sheet).toBeHidden()
      await expect(menu).toBeFocused()
    },
  )
})

test("the home page is accessible", async ({ page }) => {
  await page.goto("/")
  await expectAccessible(page)
})
