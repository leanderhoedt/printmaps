import type { Page } from "@playwright/test"

import { E2E_TILES, expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 22 (FR-009 map quality, FR-010, FR-047): street tiles from configuration over the Printed Atlas sheet. At
// street zoom the tiles' credit shows next to the sheet's, and the sheet's own town names give way; a tile outage
// leaves the map (the sheet) and the list working. The e2e build's tiles are empty (fixtures.ts), so this checks the
// wiring; the cartography itself is in docs/review/evidence/22-basemap/.
const STREET_VIEW = "/explore?place=ghent&bbox=3.725,51.052,3.737,51.059" // about 850 m across, around D01: street zoom
const map = (page: Page) => page.getByRole("region", { name: "Map of these results" })
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })

test("at street zoom the street tiles load with their OpenStreetMap credit, beside the sheet's", async ({
  page,
}) => {
  const tiles: string[] = []
  page.on("request", (r) => {
    if (/\/e2e-tiles\/\d+\//.test(r.url())) tiles.push(r.url())
  })
  await page.goto(STREET_VIEW)
  await ready(page)
  await expect.poll(() => tiles.length).toBeGreaterThan(0)
  expect(tiles.every((url) => Number(url.split("/e2e-tiles/")[1]!.split("/")[0]) >= 11)).toBe(true)
  const credit = map(page).locator(".maplibregl-ctrl-attrib")
  await expect(credit.getByRole("link", { name: "© OpenStreetMap" })).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/copyright",
  )
  await expect(credit).toContainText("Base map: Natural Earth (public domain)")
  await expect(page.locator(".atlas-map [data-street-names]")).toHaveCount(1)
})

test("Belgium's sheet loads no street tile", async ({ page }, info) => {
  once(info)
  const tiles: string[] = []
  page.on("request", (r) => {
    if (/\/e2e-tiles\/\d+\//.test(r.url())) tiles.push(r.url())
  })
  await page.goto("/explore?place=brussels&within=all")
  await ready(page)
  await page.waitForLoadState("networkidle")
  // Zoomed out to the country the sheet alone draws: no street tile, no OSM credit.
  expect(tiles).toEqual([])
  await expect(map(page).locator(".maplibregl-ctrl-attrib")).not.toContainText("OpenStreetMap")
})

test("a street-tile outage keeps the map and the list: the sheet stays underneath", async ({
  page,
}) => {
  await page.context().route(E2E_TILES, (route) => route.abort("connectionrefused"))
  await page.goto(STREET_VIEW)
  await ready(page)
  await expect(page.locator(".atlas-map")).not.toHaveAttribute("data-state", "failed")
  await expect(map(page)).not.toContainText("Map unavailable right now.")
  await expect(page.getByRole("link", { name: "View profile of Demo Print House 01" })).toBeVisible()
  await expect(map(page).locator(".maplibregl-ctrl-attrib")).toContainText(
    "Base map: Natural Earth (public domain)",
  )
})
