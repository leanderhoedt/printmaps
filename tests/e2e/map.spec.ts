import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  once,
  storedPointsIn,
} from "./helpers"

// Ticket 11 (FR-009 J1 through the map, FR-013, FR-014, ADR-0005, ADR-0006): the live map on /explore draws the current
// results, selecting a marker opens its popover and marks its card, the card rings its marker, and without the map
// library the list and profile links still work.
const GHENT = "/explore?place=ghent"
const map = (page: Page) => page.getByRole("region", { name: "Map of these results" })
const ready = async (page: Page) =>
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
const marker = (page: Page, name: string) =>
  map(page).getByRole("button", { name: new RegExp(`^\\d+\\. ${name},`) })
/** The shop's marker, through its cluster when it shares one: a cluster zooms in until the shop stands alone. */
async function reveal(page: Page, name: string) {
  const own = marker(page, name)
  const id = await card(page, name).getAttribute("data-shop-card")
  for (let i = 0; i < 4 && !(await own.isVisible()); i++)
    await map(page).locator(`.map-cluster[data-members~="${id}"]`).click()
  await expect(own).toBeVisible()
  return own
}
const card = (page: Page, name: string) =>
  page.locator("[data-shop-card]").filter({ has: page.getByRole("heading", { name }) })

// Zooms are instant, so a cluster's zoom has finished before the next step looks at the map.
test.use({ contextOptions: { reducedMotion: "reduce" } })

test(
  "J1 through the map: Ghent → the D01 marker → View profile → the profile",
  JOURNEY,
  async ({ page }) => {
    await page.goto(GHENT)
    await ready(page)
    const d01 = await reveal(page, "Demo Print House 01")
    await expect(d01).toHaveAccessibleName("01. Demo Print House 01, Ghent")
    await d01.click()
    await expect(d01).toHaveAttribute("aria-pressed", "true")
    await expect(card(page, "Demo Print House 01")).toHaveAttribute("aria-current", "true")
    const popover = map(page).locator(".maplibregl-popup")
    await expect(popover).toContainText("Demo Print House 01")
    const website = popover.getByRole("link", { name: /^Website of Demo Print House 01/ })
    await expect(website).toHaveAttribute("target", "_blank")
    await expect(website).toHaveAttribute("rel", "noopener noreferrer")
    await popover.getByRole("link", { name: /^View profile/ }).click()
    await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  },
)

test("selection: a card rings its marker; Esc closes the popover and returns focus to the marker", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "pointing at a card is a desktop interaction; phones tap markers")
  await page.goto(GHENT)
  await ready(page)
  const d07 = await reveal(page, "Demo Copy Shop 07")
  await card(page, "Demo Copy Shop 07").hover()
  await expect(d07).toHaveClass(/is-hover/)
  await d07.focus()
  await page.keyboard.press("Enter")
  await expect(d07).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
  await expect(map(page).locator(".maplibregl-popup")).toHaveCount(0)
  await expect(d07).toBeFocused()
  await expect(card(page, "Demo Copy Shop 07")).not.toHaveAttribute("aria-current", "true")
})

test("shops on one point stay reachable: at the closest zoom their cluster lists them", async ({
  page,
}) => {
  // D10 and D14 are city-level: both sit on Ghent's reference point, which no zoom can part.
  await page.goto(GHENT)
  await ready(page)
  const id = await card(page, "Demo Quick Print 10").getAttribute("data-shop-card")
  const popover = map(page).locator(".maplibregl-popup")
  for (let i = 0; i < 4 && !(await popover.isVisible()); i++)
    await map(page).locator(`.map-cluster[data-members~="${id}"]`).click()
  await expect(popover).toContainText("2 shops here")
  await popover.getByRole("button", { name: /^\d+\. Demo Quick Print 10,/ }).press("Enter")
  await expect(popover).toContainText("Shown at city level. The exact address isn't public.")
  await expect(card(page, "Demo Quick Print 10")).toHaveAttribute("aria-current", "true")
  await expectAccessible(page)
  // Keyboard: focus moved into the shop's popover; Esc closes it and returns to the cluster that stands for the shop.
  await expect(popover.getByRole("link", { name: /^View profile/ })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(popover).toHaveCount(0)
  await expect(map(page).locator(`.map-cluster[data-members~="${id}"]`)).toBeFocused()
})

test("keyboard focus on a card rings the marker or cluster that stands for it", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "the list and the map are side by side from 1024px; phones tap markers")
  await page.goto(GHENT)
  await ready(page)
  // D10 shares Ghent's reference point with D14, so a cluster always stands for it.
  await card(page, "Demo Quick Print 10")
    .getByRole("link", { name: /^View profile/ })
    .focus()
  const id = await card(page, "Demo Quick Print 10").getAttribute("data-shop-card")
  await expect(map(page).locator(`.map-cluster[data-members~="${id}"]`)).toHaveClass(/is-hover/)
})

test("Enter on a cluster zooms in and keeps focus on the map, on what now stands for its lead shop", async ({
  page,
}) => {
  await page.goto(GHENT)
  await ready(page)
  const id = await card(page, "Demo Print House 01").getAttribute("data-shop-card")
  await map(page).locator(`.map-cluster[data-members~="${id}"]`).press("Enter")
  await expect(
    map(page).locator(`[data-shop-id="${id}"]:focus, .map-cluster[data-members~="${id}"]:focus`),
  ).toHaveCount(1)
})

test("markers are the results: one per listed shop, city level at the place's reference point, never a stored point", async ({
  page,
}, info) => {
  once(info)
  await page.goto(GHENT)
  await ready(page)
  const cards = await page.locator("[data-shop-card]").count()
  await expect(map(page).locator("[data-shop-id]")).toHaveCount(cards) // the scoped search's results, not a full table
  // City-level shops share their town's reference point, so D10 sits in a cluster; check the element itself.
  const d10 = map(page).locator('[data-shop-id][aria-label*=". Demo Quick Print 10,"]')
  await expect(d10).toHaveClass(/marker-approx/)
  await expect(d10).toHaveAttribute("data-lng", "3.725")
  await expect(d10).toHaveAttribute("data-lat", "51.054")
  expect(storedPointsIn(await page.content())).toEqual([])
})

test("without the map library, the list and its profile links still work, and the page says the map is unavailable", async ({
  page,
}, info) => {
  once(info)
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  // Fail the chunk that carries MapLibre, as a blocker or a broken CDN would.
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (body.includes("maplibregl-marker")) return route.abort() // a class only MapLibre writes
    return route.fulfill({ response, body })
  })
  await page.goto(GHENT)
  await expect(map(page)).toContainText("Map unavailable right now.")
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "failed")
  await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
  await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  expect(errors).toEqual([])
})

test("the map and its selected state are accessible and fit at every width", async ({ page }) => {
  await page.goto(GHENT)
  await ready(page)
  await (await reveal(page, "Demo Print House 01")).click()
  await expectAccessible(page)
  await expectNoOverflow(page)
})
