import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  recordShifts,
  shiftsSoFar,
} from "./helpers"

// Ticket 28 (FR-005, D-026, COMPONENT-STATES §3a, TEST-SEAMS J2 and J10 portrait): on phones /explore opens on the live
// map with the results sheet at half. The sheet snaps (peek, half, near-full) by drag, flick or the "Resize results"
// handle; Map | List keeps the same map; the view goes in the link and the visit's memory; the list scrolls without moving
// the map or the page; a marker raises the sheet to its card.
const GHENT = "/explore?place=ghent"
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
const shell = (page: Page) => page.locator(".results-shell")
const handle = (page: Page) => page.getByRole("button", { name: "Resize results" })
const view = (page: Page, name: "Map" | "List") =>
  page.getByRole("group", { name: "Show results as" }).getByRole("button", { name })
const cardIds = (page: Page) =>
  page
    .locator("#results-list [data-shop-card]")
    .evaluateAll((cards) => cards.map((c) => c.getAttribute("data-shop-card")))
/** Where the sheet, the stage and the zoom buttons are, in px of the screen. */
const geometry = (page: Page) =>
  page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)!.getBoundingClientRect()
    const zoom = document.querySelector(".maplibregl-ctrl-zoom-out")?.getBoundingClientRect()
    const credit = document.querySelector(".maplibregl-ctrl-attrib")?.getBoundingClientRect()
    return {
      screen: innerHeight,
      stage: top(".results-shell").top,
      sheet: top("[data-sheet]").top,
      zoomBottom: zoom?.bottom ?? 0,
      creditBottom: credit?.bottom ?? Infinity,
      count: top("#results-list").top,
    }
  })

test.beforeEach(({}, info) => test.skip(!isPhone(info), "the map-first shell is the phone layout"))

test("J10 portrait: opens on the map with the sheet at half, the map band and controls clear at every phone size", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390x844-light", "one project walks the sizes itself")
  for (const [width, height] of [
    [320, 568],
    [360, 780],
    [375, 812],
    [390, 844],
    [430, 932],
    [375, 560],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto(GHENT)
    await ready(page)
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    const g = await geometry(page)
    const band = (g.sheet - g.stage) / g.screen
    expect(band, `${width}×${height} map band`).toBeGreaterThanOrEqual(height >= 812 ? 0.45 : 0.4)
    expect(g.zoomBottom, `${width}×${height} zoom above the sheet`).toBeLessThanOrEqual(g.sheet)
    // At every snap the controls stay above the sheet's edge (§3a "Controls").
    // Peek, half, near-full, and back to half: the session must not carry List to the next size.
    for (const key of ["ArrowDown", "ArrowUp", "ArrowUp", "ArrowDown"]) {
      await handle(page).press(key)
      await page.waitForTimeout(250)
      const at = await geometry(page)
      expect(at.zoomBottom, `${width}×${height} after ${key}`).toBeLessThanOrEqual(at.sheet)
      expect(at.creditBottom, `${width}×${height} credit after ${key}`).toBeLessThanOrEqual(
        at.sheet + 1,
      )
    }
    await expect(
      page
        .getByRole("main")
        .getByRole("status")
        .filter({ hasText: /^\d+ shops? / }),
    ).toBeInViewport()
  }
})

test(
  "the handle cycles on Enter and moves with the arrow keys; reduced motion snaps at once",
  JOURNEY,
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(GHENT)
    await ready(page)
    await handle(page).focus()
    await page.keyboard.press("Enter")
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await expect(handle(page)).toHaveAttribute("aria-expanded", "true")
    // Instant: the sheet is already at its new height, with no transition to wait for.
    const now = await page.evaluate(() => {
      const sheet = document.querySelector("[data-sheet]")!
      return [getComputedStyle(sheet).transitionDuration, sheet.getBoundingClientRect().top]
    })
    expect(now[0]).toBe("0s")
    await page.keyboard.press("ArrowDown")
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    await page.keyboard.press("ArrowDown")
    await expect(shell(page)).toHaveAttribute("data-snap", "peek")
    await page.keyboard.press("ArrowUp")
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    await expect(handle(page)).toHaveAttribute("aria-expanded", "false")
  },
)

test(
  "dragging the handle up settles at near-full; a flick down goes to the next snap down",
  JOURNEY,
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" }) // snaps at once, so the handle is where the test reads it
    await page.goto(GHENT)
    await ready(page)
    const box = (await handle(page).boundingBox())!
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 400, { steps: 20 })
    await page.mouse.up()
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    const top = (await handle(page).boundingBox())!.y + 20
    await page.mouse.move(x, top)
    await page.mouse.down()
    await page.mouse.move(x, top + 60, { steps: 2 }) // short and fast
    await page.mouse.up()
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
  },
)

test(
  "Map | List keeps the same map, puts the view in the link, and a reload restores it (J2)",
  JOURNEY,
  async ({ page }) => {
    await page.goto(`${GHENT}&process=digital&inHouse=1`)
    await ready(page)
    await page.evaluate(() => {
      ;(window as unknown as { canvas: Element }).canvas =
        document.querySelector(".maplibregl-canvas")!
    })
    const before = await cardIds(page)
    await view(page, "List").click()
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await expect(page).toHaveURL(/process=digital.*inHouse=1.*view=list/)
    await view(page, "Map").click()
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    await expect(page).not.toHaveURL(/view=/)
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { canvas: Element }).canvas ===
          document.querySelector(".maplibregl-canvas"),
      ),
    ).toBe(true)
    await view(page, "List").click()
    const url = page.url()
    await page.reload()
    await ready(page)
    expect(page.url()).toBe(url)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    expect(await cardIds(page)).toEqual(before)
  },
)

// R-103 (owner 2026-11-22): the view on show lasts while the visitor moves on from it (a search, a suggestion, a
// profile and Back); a fresh link without a view opens on the map, as the server lays it out, never switching after its
// first paint; a link that names its view wins.
test(
  "List lasts through the next search and suggestion; a fresh link opens on the map without moving; a link that names its view wins",
  JOURNEY,
  async ({ page, browserName }) => {
    await recordShifts(page)
    await page.goto(GHENT)
    await ready(page)
    await view(page, "List").click()
    const search = page.getByRole("combobox", { name: "Shop name, city or postal code" })
    await search.fill("antwerp")
    await search.press("Enter")
    await page.waitForURL((url) => url.searchParams.get("q") === "antwerp")
    await expect(page).toHaveURL(/view=list/)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    // A suggestion's link has no view: the page keeps the one on show.
    await search.fill("Gen")
    await expect(
      page.getByRole("option", { name: /^Ghent, Flemish Region, Belgium\s*Place$/ }),
    ).toBeVisible()
    for (let step = 0; step < 8; step++) {
      await search.press("ArrowDown")
      if (await page.getByRole("option", { name: /^Ghent/, selected: true }).count()) break
    }
    await search.press("Enter")
    await expect(page).toHaveURL(/place=ghent.*view=list/)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    // Back and Forward keep the view on show, and so does a profile opened from the list and left with Back.
    await page.goBack()
    await expect(page).toHaveURL(/q=antwerp.*view=list/)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await page.goForward()
    await expect(page).toHaveURL(/place=ghent.*view=list/)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await page
      .locator("#results-list")
      .getByRole("link", { name: /^View profile of / })
      .first()
      .click()
    await page.waitForURL(/\/shops\//)
    await page.goBack()
    await expect(page).toHaveURL(/place=ghent.*view=list/)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await page.goto("/explore?place=antwerp")
    await ready(page)
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    // Only Chromium reports layout shifts (elsewhere the sum is 0 by construction); a second for the sheet's settling.
    if (browserName === "chromium") {
      await page.waitForTimeout(1_000)
      const { sum, moved } = await shiftsSoFar(page)
      expect(sum, moved).toBeLessThan(0.05)
    }
    await page.goto("/explore?place=antwerp&view=list")
    await ready(page)
    await expect(shell(page)).toHaveAttribute("data-snap", "full")
    await page.goto("/explore?place=antwerp&view=map")
    await ready(page)
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
  },
)

test("a touch scroll on the list moves neither the map nor the page", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }) // the sheet is at near-full before the test reads it
  await page.goto(GHENT)
  await ready(page)
  await view(page, "List").click()
  await expect(shell(page)).toHaveAttribute("data-snap", "full") // the list is where the swipe will land
  const url = page.url()
  const scrollY = await page.evaluate(() => window.scrollY)
  const list = page.locator("#results-list")
  const box = (await list.boundingBox())!
  // A one-finger swipe up on the list, as a phone sends it: touch points through the Chrome DevTools Protocol, which
  // the browser turns into a scroll (Input.synthesizeScrollGesture, which did this in one call, scrolled nothing on
  // Chrome for Linux in CI).
  const cdp = await page.context().newCDPSession(page)
  const x = box.x + box.width / 2
  const y = box.y + 120
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
  for (let step = 1; step <= 10; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: y - step * 20 }],
    })
    await page.waitForTimeout(16) // a frame between moves, as a finger moves
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
  await page.waitForTimeout(300)
  expect(page.url()).toBe(url)
})

test("tapping a marker raises the sheet to half and shows its card with its actions (FR-009)", async ({
  page,
}) => {
  await page.goto(GHENT)
  await ready(page)
  await handle(page).focus()
  await page.keyboard.press("ArrowDown")
  await expect(shell(page)).toHaveAttribute("data-snap", "peek")
  // D06 stands alone, 3 km from the centre.
  await page.locator('.atlas-map [data-shop-id="d0000000-0000-4000-8000-000000000006"]').click()
  await expect(shell(page)).toHaveAttribute("data-snap", "half")
  const card = page.locator('[data-shop-card="d0000000-0000-4000-8000-000000000006"]')
  await expect(card).toHaveAttribute("aria-current", "true")
  await expect(card.getByRole("heading", { level: 3 })).toBeInViewport()
  // Its actions: in the card, and in the marker's popover above the sheet.
  const popover = page.locator(".atlas-map .maplibregl-popup")
  await expect(popover.getByRole("link", { name: /^View profile/ })).toBeInViewport()
  await expect(popover.getByRole("link", { name: /^Website/ })).toBeInViewport()
})

test("the shell is accessible and fits at half and at near-full", async ({ page }) => {
  await page.goto(GHENT)
  await ready(page)
  await expectAccessible(page)
  await expectNoOverflow(page)
  await view(page, "List").click()
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("a swipe on the sheet's head moves the sheet, not the page", async ({ page }) => {
  await page.goto(GHENT)
  await ready(page)
  const scrollY = await page.evaluate(() => window.scrollY)
  const count = page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /^\d+ shops? / })
  const box = (await count.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Input.synthesizeScrollGesture", {
    x: box.x + 40,
    y: box.y + box.height / 2,
    yDistance: -250,
    gestureSourceType: "touch",
    speed: 600,
  })
  await expect(shell(page)).not.toHaveAttribute("data-snap", "half")
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
})

test("when the map cannot load, the list stands near-full under the note and the switch steps aside", async ({
  page,
}) => {
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (body.includes("maplibregl-marker")) return route.abort() // the chunk that carries MapLibre
    return route.fulfill({ response, body })
  })
  await page.goto(GHENT)
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "failed")
  await expect(page.getByText("Map unavailable right now.", { exact: true })).toBeInViewport()
  await expect(page.getByRole("group", { name: "Show results as" })).toBeHidden()
  // Near-full: only the note's strip of map above the sheet (once the snap has eased there).
  await expect
    .poll(async () => {
      const g = await geometry(page)
      return g.sheet - g.stage
    })
    .toBeLessThanOrEqual(130)
  await expectAccessible(page)
  // The route outlives the test otherwise: a late chunk would fetch after it ended.
  await page.unrouteAll({ behavior: "ignoreErrors" })
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("phones get the plain list, with no shell over it", async ({ page }) => {
    await page.goto(GHENT)
    await expect(page.getByRole("region", { name: "Map of these results" })).toBeHidden()
    const list = page.locator("#results-list")
    expect(await list.evaluate((el) => getComputedStyle(el).overflowY)).toBe("visible")
    await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
    await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  })
})

test("an empty view opens at half with its Zoom out and Show all in view", async ({ page }) => {
  await page.goto("/explore?bbox=2.6,49.6,2.7,49.7")
  await ready(page)
  await expect(shell(page)).toHaveAttribute("data-snap", "half")
  await expect(page.getByRole("link", { name: "Zoom out", exact: true })).toBeInViewport()
  await expect(page.getByRole("link", { name: /^Show all \d+$/ })).toBeInViewport()
})

test("List stays in the link when the map moves from the strip", async ({ page }) => {
  await page.goto(GHENT)
  await ready(page)
  await view(page, "List").click()
  await page.locator(".atlas-map").getByRole("button", { name: "Zoom in", exact: true }).click()
  await expect(page).toHaveURL(/bbox=.*view=list|view=list.*bbox=/)
  await expect(shell(page)).toHaveAttribute("data-snap", "full")
})

// Ticket 101 (owner 2026-11-19: CLS ≤ 0.1 on a representative phone): the shell is laid out from the first paint as
// it will be once the page runs (the Filters button, the map band, the plate), so loading moves nothing. Every layout
// shift while the page loads and its map gets ready is summed, input or not; the bar is half the target.
test("Explore and the landing load without moving: layout shifts sum under 0.05", async ({
  page,
}) => {
  await recordShifts(page)
  for (const path of [GHENT, "/"]) {
    await page.goto(path)
    await ready(page)
    await page.waitForTimeout(1_000) // the sheet's last transition, if one ran, and late fonts
    const { sum, moved } = await shiftsSoFar(page)
    expect(sum, `${path}: ${moved}`).toBeLessThan(0.05)
  }
})
