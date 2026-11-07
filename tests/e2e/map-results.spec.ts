import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY, once } from "./helpers"

// Ticket 20 (FR-005, FR-008, D-028, ADR-0005 §5; TEST-SEAMS S1 viewport cases): results follow the map. A visitor's
// move puts the view in the link (3 decimals) as a history entry; the list counts "in this view"; city-level listings
// the view leaves out are named with a Zoom out that brings them back; an empty view offers Zoom out and Show all.
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
const cardNames = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
const countLine = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /^\d+ shops? / })
/** Drags the map sideways, as a visitor does with the mouse. */
async function pan(page: Page, dx: number) {
  const canvas = page.locator(".atlas-map .maplibregl-canvas")
  await canvas.scrollIntoViewIfNeeded() // the sticky map is taller than what is left of the first screen
  const box = (await canvas.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y, { steps: 8 })
  await page.mouse.up()
}
/** A square view of `km2` around (lng, lat), as the link writes it. */
const square = (lng: number, lat: number, km2: number) => {
  const half = Math.sqrt(km2) / 2
  const dLat = half / 111.2
  const dLng = half / (111.32 * Math.cos((lat * Math.PI) / 180))
  return [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map((v) => v.toFixed(3)).join(",")
}

test(
  "panning puts the view in the link and the list follows; Back and Forward restore it",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(isPhone(info), "a mouse drag pans on wide screens; phones pan with two fingers")
    await page.goto("/explore?place=ghent")
    await ready(page)
    await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
    await pan(page, 160)
    await expect(page).toHaveURL(/bbox=-?\d+\.\d{1,3}%2C/)
    await expect(countLine(page)).toHaveText(/match(es)? in this view/)
    const inView = await cardNames(page)
    await page.goBack()
    await expect(page).not.toHaveURL(/bbox=/)
    await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
    await page.goForward()
    await expect(page).toHaveURL(/bbox=/)
    expect(await cardNames(page)).toEqual(inView)
  },
)

test("with the toggle off, moving the map leaves the results and the link alone", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "phones always follow the map")
  await page.goto("/explore?place=ghent")
  await ready(page)
  await page.getByRole("checkbox", { name: "Update results when the map moves" }).click()
  const before = page.url()
  await pan(page, 160)
  await page.waitForTimeout(500)
  expect(page.url()).toBe(before)
})

test("a view the 25% rule leaves Ghent's city-level shops out of names them; Zoom out brings them back", async ({
  page,
}, info) => {
  once(info)
  // 30 km² around Ghent's reference point: less than a quarter of Ghent's 156 km² (TEST-SEAMS S1).
  await page.goto(`/explore?bbox=${square(3.725, 51.054, 30)}`)
  await expect(page.getByRole("main")).toContainText(
    "2 more shops in Ghent are listed at city level. Zoom out to include them.",
  )
  expect(await cardNames(page)).not.toContain("Demo Quick Print 10")
  await page.getByRole("link", { name: "Zoom out" }).click()
  await expect(page.getByRole("main")).not.toContainText("listed at city level. Zoom out")
  expect(await cardNames(page)).toEqual(
    expect.arrayContaining(["Demo Quick Print 10", "Demo Home Studio 14"]),
  )
})

test("an empty view says so and offers Zoom out and Show all", async ({ page }, info) => {
  once(info)
  await page.goto("/explore?bbox=2.6,49.6,2.7,49.7")
  await expect(page.getByRole("main")).toContainText("No shops in this view")
  await page.getByRole("link", { name: /^Show all \d+$/ }).click()
  await expect(page).toHaveURL(/\/explore$/)
  expect((await cardNames(page)).length).toBeGreaterThan(0)
})

test("a malformed view is skipped and reported; the search still runs", async ({ page }, info) => {
  once(info)
  await page.goto("/explore?place=ghent&bbox=3.8,51,3.7,51.1")
  await expect(page.getByRole("main")).toContainText("weren't recognised and were skipped")
  await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
})

test("results in a view are accessible and fit at every width", async ({ page }, info) => {
  await page.goto(`/explore?place=ghent&bbox=${square(3.725, 51.054, 30)}`)
  await expect(countLine(page)).toHaveText(/in this view/)
  if (isPhone(info))
    await expect(
      page.getByRole("checkbox", { name: "Update results when the map moves" }),
    ).toHaveCount(0)
  await expectAccessible(page)
  await expectNoOverflow(page)
})
