import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, once } from "./helpers"

// Geo-expansion ticket 18 (ADR-0012 §12, D-084 §10): the flat map reaches every country in scope over a world sheet;
// a view too wide to search says so instead of listing, and nothing is searched.
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
const TOO_WIDE = "This view is too wide to list shops"
/** Honolulu to the Baltic: far wider than a search takes. */
const WORLD = "-170,-56,40,72"
const label = (page: Page, text: string) =>
  page.locator(".atlas-map .map-label", { hasText: new RegExp(`^${text}$`, "i") })
/** The /api/shops calls this page makes. */
function searches(page: Page) {
  const sent: string[] = []
  page.on("request", (r) => {
    const url = new URL(r.url())
    if (url.pathname === "/api/shops") sent.push(url.search)
  })
  return sent
}

test("the map goes to Honolulu, Anchorage, Ushuaia, Helsinki, Chicago and Buenos Aires", async ({
  page,
}, info) => {
  once(info)
  for (const [city, lng, lat] of [
    ["Honolulu", -157.86, 21.31],
    ["Anchorage", -149.9, 61.22],
    ["Ushuaia", -68.3, -54.8],
    ["Helsinki", 24.94, 60.17],
    ["Chicago", -87.63, 41.88],
    ["Buenos Aires", -58.45, -34.65],
  ] as const) {
    const view = [lng - 0.4, lat - 0.2, lng + 0.4, lat + 0.2].map((v) => v.toFixed(3)).join(",")
    await page.goto(`/explore?bbox=${view}`)
    await ready(page)
    // The camera is there, not held at a bound: zooming in puts a view about the city in the link.
    await page.locator(".atlas-map").getByRole("button", { name: "Zoom in" }).click()
    await expect.poll(() => new URL(page.url()).searchParams.get("bbox"), city).not.toBe(view)
    const [w, s, e, n] = new URL(page.url()).searchParams.get("bbox")!.split(",").map(Number)
    expect(Math.abs((w! + e!) / 2 - lng), `${city} longitude`).toBeLessThan(0.3)
    expect(Math.abs((s! + n!) / 2 - lat), `${city} latitude`).toBeLessThan(0.3)
  }
})

test("a view too wide to search says so, lists nothing and searches nothing", async ({
  page,
}, info) => {
  const sent = searches(page)
  await page.goto(`/explore?place=ghent&bbox=${WORLD}`)
  const main = page.getByRole("main")
  await expect(main).toContainText(TOO_WIDE)
  await expect(main).toContainText("Zoom in to list shops")
  await expect(main).not.toContainText("weren't recognised")
  await expect(main.locator("[data-shop-card]")).toHaveCount(0)
  await ready(page)
  await expect(page.locator(".atlas-map .map-marker, .atlas-map .map-cluster")).toHaveCount(0)
  if (isPhone(info)) {
    // The filters sheet counts nothing either.
    await main.getByRole("button", { name: /^Filters/ }).click()
    const sheet = page.getByRole("dialog")
    await expect(sheet.getByRole("button", { name: "Show results" })).toBeVisible()
    await sheet.getByRole("switch", { name: "In-house only" }).click()
    await page.waitForTimeout(600) // past the count's delay
    await page.keyboard.press("Escape")
  }
  expect(sent).toEqual([])
  await expectAccessible(page)
  await expectNoOverflow(page)
  await main.getByRole("link", { name: "Show the list without the map view" }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent$/)
  await expect(main).toContainText(/within 15 km of Ghent/)
})

test("a linked view too wide to search opens as linked, also inside the neighbourhood", async ({
  page,
}, info) => {
  // Only a small map must go below the neighbourhood's zoom to show it.
  test.skip(!isPhone(info), "a wide map shows this view at the neighbourhood's zoom")
  await page.goto("/explore?bbox=-2.4,47.3,10.4,54.7")
  await ready(page)
  await expect(page.getByRole("main")).toContainText(TOO_WIDE)
  // The whole linked view, so below the neighbourhood's scale.
  await expect(page.locator(".atlas-map [data-world]")).toHaveCount(1)
})

test("from Ghent the map zooms out beyond the neighbourhood that first held it", async ({
  page,
}) => {
  await page.goto("/explore?place=ghent")
  await ready(page)
  const zoomOut = page.locator(".atlas-map").getByRole("button", { name: "Zoom out" })
  // The neighbourhood is 13 degrees wide: a view wider than that has left it.
  const width = () => {
    const [west, , east] = new URL(page.url()).searchParams.get("bbox")?.split(",") ?? []
    return Number(east ?? 0) - Number(west ?? 0)
  }
  for (let i = 0; i < 12 && width() <= 13 && (await zoomOut.isEnabled()); i++) {
    const before = page.url()
    await zoomOut.click()
    await expect.poll(() => page.url()).not.toBe(before)
  }
  expect(width()).toBeGreaterThan(13)
})

test("the world sheet names the oceans and the countries with published shops", async ({
  page,
}) => {
  const world = page.waitForResponse("**/map/world.geojson")
  await page.goto(`/explore?bbox=${WORLD}`)
  await ready(page)
  expect((await world).status()).toBe(200)
  await expect(label(page, "Atlantic Ocean")).toBeVisible()
  await expect(label(page, "Belgium").filter({ visible: true })).toHaveCount(1)
  // The neighbourhood's names wait for its scale.
  await expect(label(page, "North Sea")).toBeHidden()
  await expect(label(page, "Antwerp.*")).toBeHidden()
})
