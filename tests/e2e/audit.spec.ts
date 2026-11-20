import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, once, settle } from "./helpers"

// Ticket 65 (TEST-SEAMS J5–J9; owner 2026-11-18: "Finish J5–J9 where possible; verify keyboard, focus, map, mobile and
// landscape accessibility"): the final pass over every public route. J6 runs at every project (360, 390, 768, 1280 and
// 1440 wide, light and dark); J5, J7 and J9 run once, in desktop Chrome; J8 at 1440 and 360. Landscape phones are
// landscape.spec's (it runs axe there too).
/**
 * Every public route, the status it must answer and, where it shows data, what proves the data arrived: the result cards
 * ("cards") or the listing's name. A streamed page answers before its data (owner 2026-11-19, section 11), so the status
 * alone says nothing; the fixtures also fail any test on which the error page shows (fixtures.ts errorPagesShown).
 */
const PUBLIC: [string, number, ("cards" | string)?][] = [
  ["/", 200, "cards"],
  ["/explore", 200, "cards"],
  ["/explore?place=ghent", 200, "cards"],
  ["/explore?place=ghent&view=list", 200, "cards"],
  ["/shops/demo-print-house-01", 200, "Demo Print House 01"],
  ["/shops/demo-quick-print-10", 200, "Demo Quick Print 10"], // a city-level listing
  ["/places/be/ghent", 200, "cards"],
  ["/capabilities/digital", 200, "cards"],
  ["/add-shop", 200],
  ["/about", 200],
  ["/methodology", 200],
  ["/privacy", 200],
  ["/terms", 200],
  ["/press", 200],
  ["/contact", 200],
  ["/removal", 200],
  ["/login", 200],
  ["/report/d0000000-0000-4000-8000-000000000008", 200, "Demo Screen Print 08"],
  ["/shops/demo-copy-shop-07/claim", 200, "Demo Copy Shop 07"], // an unclaimed listing's claim steps
  ["/shops/demo-copy-shop-07/claim/sign-in", 200, "Demo Copy Shop 07"],
  ["/shops/demo-copy-shop-07/claim/evidence", 200, "Demo Copy Shop 07"],
  ["/no-longer-listed", 200],
  ["/shops/no-such-shop", 404],
]
const CREDIT = "a project by PREPTA"
const WEBSITE = "https://demo-print-house-01.example" // D01's website (db/seed.sql)

/** Waits for what a route loads after the page: its map, when it has one, at any width. */
async function ready(page: Page) {
  const map = page.locator(".atlas-map")
  if (await map.count())
    await expect(map.first()).toHaveAttribute("data-state", "ready", { timeout: 15_000 })
  await settle(page)
}

test.describe("J6: axe on every public route", () => {
  for (const [path, status, content] of PUBLIC)
    test(`${path}: answers ${status}${content ? ", shows its data" : ""}, no violation`, async ({
      page,
    }) => {
      const response = await page.goto(path)
      expect(response!.status(), path).toBe(status)
      await ready(page)
      // The landing shows its cards only in the phone shells; from md its map has the shops.
      if (content === "cards") await expect(page.locator("[data-shop-card]").first()).toBeAttached()
      else if (content) await expect(page.getByRole("main")).toContainText(content)
      await expectAccessible(page)
    })
})

test("J7: no public route sets a cookie or asks another origin", async ({ page }, info) => {
  once(info)
  const origins = new Set<string>()
  page.on("request", (request) => origins.add(new URL(request.url()).origin))
  for (const [path] of PUBLIC) {
    await page.goto(path)
    await page.waitForLoadState("networkidle")
  }
  expect(await page.context().cookies()).toEqual([])
  expect([...origins].filter((o) => o !== new URL(page.url()).origin)).toEqual([])
})

test("J8: the maker credit is visible on every public route, and the map's attribution, at 1440 and 360", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(180_000)
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: width === 360 ? 780 : 900 })
    for (const [path] of PUBLIC) {
      await page.goto(path)
      await expect(
        page.getByRole("contentinfo").getByText(CREDIT),
        `${width} ${path}`,
      ).toBeVisible()
    }
    await page.goto("/explore?place=ghent")
    await ready(page)
    // At 360 MapLibre shows its compact attribution (the "i" control); it is there and visible either way, and names the
    // map data shown at this zoom (the base map's, or OpenStreetMap's once street tiles draw).
    const attribution = page.locator(".maplibregl-ctrl-attrib").first()
    await expect(attribution, `${width}`).toBeVisible()
    await expect(attribution).toContainText(/Natural Earth|OpenStreetMap/)
  }
})

test("J9: with reduced motion nothing moves for longer than 0.01 s, while loading or after", async ({
  page,
}, info) => {
  once(info)
  await page.emulateMedia({ reducedMotion: "reduce" })
  const longest = () =>
    page.evaluate(() => {
      const seconds = (value: string) =>
        Math.max(
          0,
          ...value
            .split(",")
            .map((v) => (v.trim().endsWith("ms") ? parseFloat(v) / 1000 : parseFloat(v))),
        )
      let worst = { seconds: 0, element: "" }
      for (const el of document.querySelectorAll("*"))
        for (const pseudo of [null, "::before", "::after"]) {
          const style = getComputedStyle(el, pseudo)
          const animated = style.animationName !== "none" ? seconds(style.animationDuration) : 0
          const s = Math.max(animated, seconds(style.transitionDuration))
          if (s > worst.seconds)
            worst = { seconds: s, element: `${el.tagName}${pseudo ?? ""}.${el.className}` }
        }
      return worst
    })
  for (const path of ["/", "/explore?place=ghent", "/shops/demo-print-house-01", "/add-shop"]) {
    // Skeletons and loading states first, then the settled page.
    await page.goto(path, { waitUntil: "domcontentloaded" })
    const loading = await longest()
    expect(loading.seconds, `${path} loading: ${loading.element}`).toBeLessThanOrEqual(0.01)
    await ready(page)
    const settled = await longest()
    expect(settled.seconds, `${path}: ${settled.element}`).toBeLessThanOrEqual(0.01)
  }
  // The filter sheet (phones), open, moves no longer either.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/explore?place=ghent")
  await page.locator("[data-filters-trigger]").first().click()
  await expect(page.getByRole("dialog")).toBeVisible()
  const sheet = await longest()
  expect(sheet.seconds, `filter sheet: ${sheet.element}`).toBeLessThanOrEqual(0.01)
})

type Stop = {
  el: string
  label: string
  ring: number
  search: boolean
  filters: boolean
  card: boolean
  href: string
  inMain: boolean
}

test("J5: skip link → search → filters → first card → profile → website by keyboard, each stop with a 2 px ring", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(120_000)
  /** The focused element and its ring: a visible outline (the brand's is 3 px), never a shadow or a clear colour. */
  const focused = () =>
    page.evaluate((): Stop | null => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const style = getComputedStyle(el)
      const visible =
        style.outlineStyle !== "none" &&
        !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(style.outlineColor)
      return {
        el: el.tagName,
        label: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? "",
        ring: visible ? parseFloat(style.outlineWidth) : 0,
        search: el.getAttribute("role") === "combobox",
        // The filters: the phones' Filters button, or on wider screens the first inline group (a disclosure).
        filters:
          el.hasAttribute("data-filters-trigger") ||
          (el.tagName === "SUMMARY" && !!el.closest("form")),
        card: el.tagName === "A" && !!el.closest("[data-shop-card]"),
        href: (el as HTMLAnchorElement).href ?? "",
        inMain: !!el.closest("main"),
      }
    })
  /** Tabs until `want` holds, checking the ring at every stop on the way. */
  const tabTo = async (want: (stop: Stop) => boolean, what: string) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press("Tab")
      const stop = await focused()
      if (!stop) continue
      expect(stop.ring, `${what}: the stop "${stop.label}" (${stop.el})`).toBeGreaterThanOrEqual(2)
      if (want(stop)) return stop
    }
    throw new Error(`${what} was never reached by Tab`)
  }
  await page.goto("/explore?place=ghent&view=list")
  await ready(page)
  // The skip link is the first stop and moves focus into the page's main content.
  const skip = await tabTo(() => true, "the skip link")
  expect(skip.label).toContain("Skip to main content")
  await page.keyboard.press("Enter")
  await tabTo((s) => s.inMain && s.search, "the search")
  await tabTo((s) => s.filters, "the filters")
  await tabTo((s) => s.card, "the first card")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/shops\//)
  // On D01's profile (its website is known), the keyboard reaches that website.
  await page.goto("/shops/demo-print-house-01")
  await ready(page)
  const site = await tabTo((s) => s.href.startsWith(WEBSITE), "the shop's website")
  expect(site.href.startsWith(WEBSITE)).toBe(true)
})
