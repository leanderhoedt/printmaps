import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY, once } from "./helpers"

// Ticket 20 (FR-005, FR-008, D-028, ADR-0005 §5; TEST-SEAMS S1 viewport cases): results follow the map. A visitor's
// move puts the view in the link (3 decimals) as a history entry; the list counts "in this view"; city-level listings
// the view leaves out are named with a Zoom out that brings them back; an empty view keeps the map and offers Zoom out
// and Show all; a view wider than a search takes leaves the link.
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
const cardNames = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
const countLine = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /^\d+ shops? / })
const mapButton = (page: Page, name: string) =>
  page.locator(".atlas-map").getByRole("button", { name, exact: true })
const sort = (page: Page) => page.getByRole("combobox", { name: "Sort" })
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
    const n = Number((await countLine(page).textContent())!.match(/^\d+/)![0])
    expect(inView).toHaveLength(Math.min(n, 50)) // the count is the cards': one page holds 50
    await page.goBack()
    await expect(page).not.toHaveURL(/bbox=/)
    await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
    await page.goForward()
    await expect(page).toHaveURL(/bbox=/)
    // The URL changes first, the list once its answer arrives: wait for it (Firefox was seen between the two).
    await expect(countLine(page)).toHaveText(/match(es)? in this view/)
    await expect.poll(() => cardNames(page)).toEqual(inView)
  },
)

test("Back and Forward restore a view with its filters and its order", async ({ page }, info) => {
  test.skip(isPhone(info), "a mouse drag pans on wide screens; phones pan with two fingers")
  await page.goto("/explore?place=ghent&process=digital")
  await ready(page)
  await pan(page, 160)
  await expect(page).toHaveURL(/process=digital.*bbox=/)
  await expect(countLine(page)).toHaveText(/in this view/)
  const followed = await cardNames(page)
  // Removing the filters keeps the view; Back brings them back.
  await page.getByRole("link", { name: "Clear all" }).click()
  await expect(page).toHaveURL(/bbox=/)
  await expect(page).not.toHaveURL(/process=/)
  await page.goBack()
  await expect(page).toHaveURL(/process=digital.*bbox=/)
  await expect.poll(() => cardNames(page)).toEqual(followed)
  await sort(page).focus()
  await sort(page).selectOption("name")
  await expect(page).toHaveURL(/process=digital.*bbox=.*sort=name/)
  await expect(page.getByRole("main")).toContainText("Sorted by name")
  const byName = await cardNames(page)
  await page.goBack()
  await expect(page).not.toHaveURL(/sort=name/)
  await expect.poll(() => cardNames(page)).toEqual(followed)
  await page.goBack()
  await expect(page).toHaveURL(/\/explore\?place=ghent&process=digital$/)
  await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
  await page.goForward()
  await page.goForward()
  await expect(page).toHaveURL(/process=digital.*bbox=.*sort=name/)
  await expect.poll(() => cardNames(page)).toEqual(byName)
})

test("zoomed out past the widest view a search takes, the page says so instead of listing and the map stays put", async ({
  page,
}, info) => {
  once(info)
  await page.goto(`/explore?place=ghent&bbox=${square(3.725, 51.054, 30)}`)
  await ready(page)
  // Each zoom out puts a wider view in the link, until the view is wider than a search takes (25 square degrees).
  const zoomOut = mapButton(page, "Zoom out")
  const area = () => {
    const [w, s, e, n] = new URL(page.url()).searchParams.get("bbox")!.split(",").map(Number)
    return (e! - w!) * (n! - s!)
  }
  for (let i = 0; i < 10 && area() <= 25; i++) {
    const before = page.url()
    await zoomOut.click()
    await expect.poll(() => page.url()).not.toBe(before)
  }
  expect(area()).toBeGreaterThan(25)
  const main = page.getByRole("main")
  await expect(main).toContainText("This view is too wide to list shops")
  await expect.poll(() => cardNames(page)).toEqual([])
  await expect(main).not.toContainText("weren't recognised")
  // Still zoomed out: the answer did not pull the map back to Ghent.
  const scale = (await page.locator(".maplibregl-ctrl-scale").textContent())!
  expect(scale).toMatch(/^\d+\s+km$/) // MapLibre writes a no-break space
  expect(parseInt(scale)).toBeGreaterThanOrEqual(20)
  // Zoomed back in, the view lists again.
  await mapButton(page, "Zoom in").click()
  await expect(countLine(page)).toHaveText(/match(es)? in this view/)
})

test("the toggle works from the keyboard; off, the zoom buttons leave the link alone; on, they move it", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "phones always follow the map")
  await page.goto("/explore?place=ghent")
  await ready(page)
  const toggle = page.getByRole("checkbox", { name: "Update results when the map moves" })
  await toggle.focus()
  await page.keyboard.press("Space")
  await expect(toggle).not.toBeChecked()
  const before = page.url()
  await mapButton(page, "Zoom in").press("Enter")
  await page.waitForTimeout(800)
  expect(page.url()).toBe(before)
  await toggle.focus()
  await page.keyboard.press("Space")
  await expect(toggle).toBeChecked()
  await mapButton(page, "Zoom in").press("Enter")
  await expect(page).toHaveURL(/bbox=/)
})

test("when the results change under keyboard focus on the map, focus stays on the map", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "a mouse drag pans on wide screens; phones pan with two fingers")
  await page.goto("/explore?place=ghent")
  await ready(page)
  await pan(page, 160)
  await expect(page).toHaveURL(/bbox=/)
  await page.locator(".atlas-map").locator(".map-marker:visible, .map-cluster").first().focus()
  await page.goBack()
  await expect(countLine(page)).toHaveText(/within 15 km of Ghent/)
  await expect(page.locator(".atlas-map :focus")).toHaveCount(1)
})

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

/** The count line's number equals the cards listed (one page holds 50). */
async function expectCountIsCards(page: Page) {
  await expect(async () => {
    const n = Number((await countLine(page).textContent())!.match(/^\d+/)![0])
    expect(await cardNames(page)).toHaveLength(Math.min(n, 50))
  }).toPass()
}
const D10 = "d0000000-0000-4000-8000-000000000010"

test("zooming in past a quarter of Ghent drops its city-level shops with a note; its Zoom out restores them in one step", async ({
  page,
}, info) => {
  once(info)
  // 50 km² around Ghent's reference point holds city-level D10; one zoom in shows a quarter of that (TEST-SEAMS S1).
  await page.goto(`/explore?bbox=${square(3.725, 51.054, 50)}`)
  await ready(page)
  expect(await cardNames(page)).toContain("Demo Quick Print 10")
  await expectCountIsCards(page)
  const before = page.url()
  await mapButton(page, "Zoom in").click()
  await expect.poll(() => page.url()).not.toBe(before)
  await expect(page.getByRole("main")).toContainText(
    "2 more shops in Ghent are listed at city level.",
  )
  expect(await cardNames(page)).not.toContain("Demo Quick Print 10")
  await expectCountIsCards(page)
  await page.getByRole("link", { name: "Zoom out to include them" }).click()
  await expect(page.getByRole("main")).not.toContainText("listed at city level")
  expect(await cardNames(page)).toContain("Demo Quick Print 10")
  await expectCountIsCards(page)
})

test("a cluster's zoom is the visitor's: the view goes into the link", async ({ page }, info) => {
  once(info) // at 1440 Ghent's first framing leaves its central cluster room to zoom before the 25% rule stops it
  await page.goto("/explore?place=ghent")
  await ready(page)
  await page
    .locator(`.atlas-map .map-cluster[data-members~="d0000000-0000-4000-8000-000000000001"]`)
    .press("Enter")
  await expect(page).toHaveURL(/bbox=/)
  await expect(countLine(page)).toHaveText(/in this view/)
  await expectCountIsCards(page)
})

test("with the toggle off, a city-level marker still leaves the map once its town is under a quarter in view", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "phones always follow the map")
  await page.goto(`/explore?bbox=${square(3.725, 51.054, 50)}`)
  await ready(page)
  const d10 = page.locator(
    `.atlas-map [data-shop-id="${D10}"], .atlas-map .map-cluster[data-members~="${D10}"]`,
  )
  await expect(d10.filter({ visible: true })).toHaveCount(1)
  await page.getByRole("checkbox", { name: "Update results when the map moves" }).click()
  await mapButton(page, "Zoom in").click()
  await expect(d10.filter({ visible: true })).toHaveCount(0)
  expect(await cardNames(page)).toContain("Demo Quick Print 10") // the list is the link's, unchanged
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
  await page.getByRole("link", { name: "Zoom out to include them" }).click()
  await expect(page.getByRole("main")).not.toContainText("listed at city level")
  expect(await cardNames(page)).toEqual(
    expect.arrayContaining(["Demo Quick Print 10", "Demo Home Studio 14"]),
  )
})

test("an empty view says so and offers Zoom out and Show all", async ({ page }, info) => {
  once(info)
  await page.goto("/explore?bbox=2.6,49.6,2.7,49.7")
  await expect(page.getByRole("main")).toContainText("No shops in this view")
  // The map stays, so the visitor can move it back to where the shops are.
  await expect(page.getByRole("region", { name: "Map of these results" })).toBeVisible()
  await page.getByRole("link", { name: "Zoom out", exact: true }).click()
  await expect(page).toHaveURL(/bbox=2\.55%2C49\.55%2C2\.75%2C49\.75/) // twice as wide and tall, about its centre
  await page.getByRole("link", { name: /^Show all \d+$/ }).click()
  await expect(page).toHaveURL(/\/explore$/)
  expect((await cardNames(page)).length).toBeGreaterThan(0)
})

test("an empty view where nothing matches anywhere is the zero-results state", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore?bbox=2.6,49.6,2.7,49.7&process=digital&region=walloon-region")
  await expect(page.getByRole("main")).toContainText("No perfect match.")
  await expect(page.getByRole("link", { name: /^Show all/ })).toHaveCount(0)
  await expect(page.getByRole("region", { name: "Map of these results" })).toBeVisible()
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
  await page.goto("/explore?bbox=2.6,49.6,2.7,49.7") // the empty view
  await expect(page.getByRole("main")).toContainText("No shops in this view")
  await expectAccessible(page)
  await expectNoOverflow(page)
})
