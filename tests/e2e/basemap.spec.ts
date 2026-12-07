import type { Page, Route } from "@playwright/test"

import { E2E_TILES, expect, isTile, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 22 (FR-009 map quality, FR-010, FR-047): street tiles from configuration over the Printed Atlas sheet. At
// street zoom the tiles' credit shows next to the sheet's, and the sheet's own town names give way; a tile outage
// leaves the map (the sheet, with its own names) and the list working. The e2e build's tiles are empty (fixtures.ts),
// so this checks the wiring; a real-tile run and the cartography are in docs/review/evidence/22-basemap/.
const STREET_VIEW = "/explore?place=ghent&bbox=3.725,51.052,3.737,51.059" // about 850 m across, around D01: street zoom
const map = (page: Page) => page.getByRole("region", { name: "Map of these results" })
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })

test("at street zoom the street tiles load with their OpenStreetMap credit, beside the sheet's", async ({
  page,
}) => {
  const tiles: string[] = []
  page.on("request", (r) => {
    if (isTile(r.url())) tiles.push(r.url())
  })
  const response = await page.goto(STREET_VIEW)
  // D-057 privacy: the tile host learns the site's origin at most, never the page or its search.
  expect(response!.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin")
  await ready(page)
  await expect.poll(() => tiles.length).toBeGreaterThan(0)
  expect(tiles.every((url) => Number(/\/(\d+)\/\d+\/\d+\.\w+/.exec(url)![1]) >= 11)).toBe(true)
  expect(tiles.every((url) => !new URL(url).search)).toBe(true)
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
    if (isTile(r.url())) tiles.push(r.url())
  })
  await page.goto("/explore?place=brussels&within=all")
  await ready(page)
  await page.waitForLoadState("networkidle")
  // Zoomed out to the country the sheet alone draws: no street tile, no OSM credit.
  expect(tiles).toEqual([])
  await expect(map(page).locator(".maplibregl-ctrl-attrib")).not.toContainText("OpenStreetMap")
  // Towns keep their own names beneath the English ones (owner ruling of 2026-11-09).
  await expect(map(page).locator(".map-label", { hasText: /^Antwerp/ })).toHaveText(
    "AntwerpAntwerpen",
  )
  await expect(map(page).locator(".map-label", { hasText: /^Brussels/ })).toHaveText(
    "BrusselsBruxelles - Brussel",
  )
})

// Geo-expansion ticket 18: the world sheet, too, draws alone below the street zoom, wide or at a city's scale.
test("the world sheet loads no street tile: the world, Chicago, Buenos Aires", async ({
  page,
}, info) => {
  once(info)
  const tiles: string[] = []
  page.on("request", (r) => {
    if (isTile(r.url())) tiles.push(r.url())
  })
  for (const view of [
    "-170,-56,40,72",
    "-88.13,41.58,-87.13,42.18", // about 1 degree across: zoom 9 to 10
    "-58.95,-34.95,-57.95,-34.35",
  ]) {
    await page.goto(`/explore?bbox=${view}`)
    await ready(page)
    await page.waitForLoadState("networkidle")
    expect(tiles, view).toEqual([])
  }
})

/** Ticket 104: the street-tile failures this page reports (its activity beacons for them, as their JSON bodies). */
function tileBeacons(page: Page) {
  const sent: unknown[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname !== "/api/activity") return
    const body = request.postDataJSON() as { event?: string }
    if (body.event === "map_tiles_failed") sent.push(body)
  })
  return sent
}
/** Tiles answered by `answer`; the TileJSON as the fixtures serve it. */
const tilesAnswer = (page: Page, answer: (route: Route, n: number) => Promise<void>) => {
  let n = 0
  return page
    .context()
    .route(E2E_TILES, (route) =>
      route.request().url().endsWith("/streets.json") ? route.fallback() : answer(route, n++),
    )
}

test("a street-tile outage keeps the map and the list: the sheet stays underneath", async ({
  page,
}) => {
  const failures = tileBeacons(page)
  await page.context().route(E2E_TILES, (route) => route.abort("connectionrefused"))
  await page.goto(STREET_VIEW)
  await ready(page)
  await expect(page.locator(".atlas-map")).not.toHaveAttribute("data-state", "failed")
  await expect(map(page)).not.toContainText("Map unavailable right now.")
  await expect(
    page.getByRole("link", { name: "View profile of Demo Print House 01" }),
  ).toBeVisible()
  // The sheet keeps its own place names: the tiles that would name places are down.
  await expect(page.locator(".atlas-map [data-street-names]")).toHaveCount(0)
  await expect(map(page).locator(".maplibregl-ctrl-attrib")).toContainText(
    "Base map: Natural Earth (public domain)",
  )
  // Ticket 104: counted once, as no answer, and nothing else in the beacon.
  await expect.poll(() => failures).toEqual([{ event: "map_tiles_failed", dimension: "network" }])
})

test.describe("street-tile failures are counted once per visit (ticket 104)", () => {
  test.beforeEach(({}, info) => once(info))

  test("tiles that load send nothing", async ({ page }) => {
    const failures = tileBeacons(page)
    const tiles: string[] = []
    page.on("requestfinished", (r) => {
      if (isTile(r.url())) tiles.push(r.url())
    })
    await page.goto(STREET_VIEW)
    await ready(page)
    await expect.poll(() => tiles.length).toBeGreaterThan(0)
    await page.waitForTimeout(1_500)
    expect(failures).toEqual([])
  })

  test("an error status: one beacon however many tiles fail, after zooming, a new style and another map; the map and the list work", async ({
    page,
  }) => {
    const failures = tileBeacons(page)
    const answered: number[] = []
    let refused = 0 // the tiles answered 503 so far
    // Partly failing: every other tile answers 503.
    await tilesAnswer(page, (route, n) => {
      answered.push(n)
      if (n % 2) {
        refused++
        return route.fulfill({ status: 503, body: "" })
      }
      return route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) })
    })
    await page.goto(STREET_VIEW)
    await ready(page)
    await expect.poll(() => failures).toEqual([{ event: "map_tiles_failed", dimension: "http" }])
    const refusedAtZoom = refused
    await map(page).getByRole("button", { name: "Zoom in" }).click()
    // Dark mode repaints the base map with a new style.
    await page.emulateMedia({ colorScheme: "dark" })
    // Wait for a tile to fail again after the zoom, which is what the beacon check below needs to mean anything. The
    // dark switch asks for no new tile (the new style keeps the street source), so the failures that matter are the
    // zoom's, and GitHub's runner answers them before the switch is done: count from the click, not from the switch. Not
    // for a count of requests either: how many the zoom asks for varies with the machine (4 to 7 on the runner, 6 here)
    // and which of them get the 503 depends on the order they are asked in. One 503 is enough; the 1 s wait after it is
    // for a wrong second beacon.
    await expect.poll(() => refused - refusedAtZoom).toBeGreaterThanOrEqual(1)
    await page.waitForTimeout(1_000)
    expect(failures).toHaveLength(1)
    await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready")
    // Another map in the same visit (the profile's, by a link: no reload), its tiles failing too: still one.
    const shown = answered.length
    await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
    await expect(page).toHaveURL(/\/shops\/demo-print-house-01/)
    await expect.poll(() => answered.length).toBeGreaterThan(shown)
    await page.waitForTimeout(1_000)
    expect(failures).toHaveLength(1)
  })

  test("tiles the map no longer needs are cancelled, not counted", async ({ page }) => {
    const failures = tileBeacons(page)
    const held: Route[] = []
    let cancelled = 0
    page.on("requestfailed", (request) => {
      if (isTile(request.url()) && /ABORTED|cancel/i.test(request.failure()?.errorText ?? ""))
        cancelled++
    })
    // Every tile waits until released; meanwhile the camera moves on, so the map cancels the ones it no longer needs.
    await tilesAnswer(page, async (route) => void held.push(route))
    await page.goto(STREET_VIEW)
    // Not `ready`: the map's first complete frame waits for these tiles.
    await expect.poll(() => held.length).toBeGreaterThan(0)
    for (let i = 0; i < 3; i++) await map(page).getByRole("button", { name: "Zoom out" }).click()
    await page.waitForTimeout(500)
    for (const route of held)
      await route
        .fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) })
        .catch(() => undefined) // cancelled by the page already
    await ready(page)
    await page.waitForTimeout(1_000)
    expect(cancelled, "tiles the map cancelled").toBeGreaterThan(0)
    expect(failures).toEqual([])
  })

  test("with the activity endpoint down, a tile failure still leaves the map and the list working", async ({
    page,
  }) => {
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(e.message))
    const failures = tileBeacons(page)
    await page.context().route("**/api/activity", (route) => route.abort("connectionrefused"))
    await tilesAnswer(page, (route) => route.fulfill({ status: 500, body: "" }))
    await page.goto(STREET_VIEW)
    await ready(page)
    await expect.poll(() => failures).toHaveLength(1)
    await map(page).getByRole("button", { name: "Zoom in" }).click()
    await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready")
    await expect(
      page.getByRole("link", { name: "View profile of Demo Print House 01" }),
    ).toBeVisible()
    expect(errors).toEqual([])
  })
})
