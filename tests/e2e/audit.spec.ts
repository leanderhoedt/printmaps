import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, isPhone, once, settle } from "./helpers"

// Ticket 65 (TEST-SEAMS J5–J9; owner 2026-11-18: "Finish J5–J9 where possible; verify keyboard, focus, map, mobile and
// landscape accessibility"): the final pass over every public route. J6 runs at every project (360, 390, 768, 1280 and
// 1440 wide, light and dark); J5, J7, J8 and J9 run once, in desktop Chrome. Landscape phones are landscape.spec's.
const PUBLIC = [
  "/",
  "/explore?place=ghent",
  "/explore?place=ghent&view=list",
  "/shops/demo-print-house-01",
  "/shops/demo-quick-print-10", // a city-level listing
  "/places/be/ghent",
  "/capabilities/digital",
  "/add-shop",
  "/about",
  "/methodology",
  "/privacy",
  "/terms",
  "/press",
  "/contact",
  "/removal",
  "/login",
  "/report/d0000000-0000-4000-8000-000000000008",
  "/shops/demo-print-house-01/claim",
  "/no-longer-listed",
  "/shops/no-such-shop", // the 404
]
const CREDIT = "a project by PREPTA"

/** Waits for what a route loads after the page: the map, when it has one. */
async function ready(page: Page, path: string) {
  if (path.startsWith("/explore") && !path.includes("view=list") && !isPhoneWidth(page))
    await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
      timeout: 15_000,
    })
  await settle(page)
}
const isPhoneWidth = (page: Page) => (page.viewportSize()?.width ?? 1440) <= 767

test.describe("J6: axe on every public route", () => {
  for (const path of PUBLIC)
    test(`${path}: no violation`, async ({ page }) => {
      await page.goto(path)
      await ready(page, path)
      await expectAccessible(page)
    })
})

test("J7: no public route sets a cookie or asks another origin", async ({ page }, info) => {
  once(info)
  const origins = new Set<string>()
  page.on("request", (request) => origins.add(new URL(request.url()).origin))
  for (const path of PUBLIC) {
    await page.goto(path)
    await page.waitForLoadState("networkidle")
  }
  expect(await page.context().cookies()).toEqual([])
  expect([...origins].filter((o) => o !== new URL(page.url()).origin)).toEqual([])
})

test("J8: every public route carries the maker credit, and the map its attribution", async ({
  page,
}, info) => {
  once(info)
  for (const path of PUBLIC) {
    await page.goto(path)
    await expect(page.getByRole("contentinfo"), path).toContainText(CREDIT)
  }
  await page.goto("/explore?place=ghent")
  await ready(page, "/explore?place=ghent")
  await expect(page.locator(".maplibregl-ctrl-attrib")).toContainText("OpenStreetMap")
})

test("J9: with reduced motion nothing moves for longer than 0.01 s", async ({ page }, info) => {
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
      for (const el of document.querySelectorAll("*")) {
        const style = getComputedStyle(el)
        const animated = style.animationName !== "none" ? seconds(style.animationDuration) : 0
        const s = Math.max(animated, seconds(style.transitionDuration))
        if (s > worst.seconds) worst = { seconds: s, element: `${el.tagName}.${el.className}` }
      }
      return worst
    })
  for (const path of ["/", "/explore?place=ghent", "/shops/demo-print-house-01", "/add-shop"]) {
    await page.goto(path)
    await ready(page, path)
    const worst = await longest()
    expect(worst.seconds, `${path}: ${worst.element}`).toBeLessThanOrEqual(0.01)
  }
  // The filter sheet (phones), opened and settled, moves no longer either.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/explore?place=ghent")
  await page.locator("[data-filters-trigger]").first().click()
  await settle(page)
  const worst = await longest()
  expect(worst.seconds, `filter sheet: ${worst.element}`).toBeLessThanOrEqual(0.01)
})

test("J5: every keyboard stop shows a focus ring of at least 2 px, and the keyboard alone reaches a shop's website", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(120_000)
  const focusRing = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const style = getComputedStyle(el)
      const outline = style.outlineStyle !== "none" ? parseFloat(style.outlineWidth) : 0
      // A ring drawn as a box shadow counts by its spread (the largest length in the shadow).
      const shadow = Math.max(
        0,
        ...(style.boxShadow.match(/-?\d+(\.\d+)?px/g) ?? []).map(parseFloat),
      )
      return {
        label: `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 40) ?? ""}`,
        ring: Math.max(outline, shadow),
      }
    })
  for (const path of [
    "/",
    "/explore?place=ghent",
    "/shops/demo-print-house-01",
    "/add-shop",
    "/about",
  ]) {
    await page.goto(path)
    await ready(page, path)
    await page.keyboard.press("Tab")
    expect((await focusRing())?.label, `${path}: the skip link comes first`).toContain(
      "Skip to main content",
    )
    for (let i = 0; i < 25; i++) {
      const stop = await focusRing()
      if (!stop) break
      expect(stop.ring, `${path}: ${stop.label}`).toBeGreaterThanOrEqual(2)
      await page.keyboard.press("Tab")
    }
  }
  // Explore → the first result → its profile → its website, by keyboard alone.
  await page.goto("/explore?place=ghent&view=list")
  await settle(page)
  let reached = false
  for (let i = 0; i < 80 && !reached; i++) {
    await page.keyboard.press("Tab")
    reached = await page.evaluate(
      () =>
        !!document.activeElement?.closest("[data-shop-card]") &&
        document.activeElement?.tagName === "A",
    )
  }
  expect(reached, "a result card's link is reachable").toBe(true)
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/shops\//)
  let website = false
  for (let i = 0; i < 60 && !website; i++) {
    await page.keyboard.press("Tab")
    website = await page.evaluate(() => {
      const el = document.activeElement as HTMLAnchorElement | null
      return el?.tagName === "A" && !!el.href && new URL(el.href).origin !== location.origin
    })
  }
  expect(website, "the shop's website link is reachable").toBe(true)
  expect((await focusRing())!.ring).toBeGreaterThanOrEqual(2)
})
