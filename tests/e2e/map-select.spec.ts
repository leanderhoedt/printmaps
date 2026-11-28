import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, isPhone, JOURNEY, once } from "./helpers"

// Ticket 18 (FR-008, FR-009, FR-010, FR-047, K-11, COMPONENT-STATES §3, TEST-SEAMS J3 and J5): the map as a finished
// product. Tiles down leave the list; the keyboard selects a marker and comes back with Esc; a `select=` link reopens
// its shop selected with its filters, and an unknown or suppressed id makes the same page; the twins stay apart;
// attribution shows in every state; a card's focus brings its marker into view.
const GHENT = "/explore?place=ghent"
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const map = (page: Page) => page.getByRole("region", { name: "Map of these results" })
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
const card = (page: Page, id: string) => page.locator(`[data-shop-card="${id}"]`)
const popover = (page: Page) => map(page).locator(".maplibregl-popup")
/** Where each visible marker and cluster is: names and rounded positions. */
const layout = (page: Page) =>
  map(page)
    .locator(".map-marker:visible, .map-cluster:visible")
    .evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return `${e.getAttribute("aria-label")}@${Math.round(r.x)},${Math.round(r.y)}`
      }),
    )
/**
 * Waits until the markers stop moving: a cluster's zoom animates, and a marker picked mid-flight may cluster again. Two
 * stable samples in a row, so a frame that a busy machine has not painted yet does not pass for the end of the move.
 */
const still = async (page: Page) => {
  let stable = 0
  let last = ""
  await expect
    .poll(
      async () => {
        await page.waitForTimeout(250)
        const now = (await layout(page)).join("|")
        stable = now === last ? stable + 1 : 0
        last = now
        return stable
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThanOrEqual(2)
}

test(
  "J3: with the base map's data cut off, the note shows, the list still filters and a profile opens",
  JOURNEY,
  async ({ page }) => {
    await page.route("**/map/*.geojson", (route) => route.abort())
    await page.goto(GHENT)
    await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "failed", {
      timeout: 20_000,
    })
    await expect(map(page)).toContainText("Map unavailable right now.")
    await expect(map(page)).toContainText("The list still works and shows every result.")
    await expect(map(page).getByText("Base map: Natural Earth (public domain)")).toBeVisible()
    await page.goto(`${GHENT}&process=digital`)
    await expect(page.getByRole("main").getByRole("listitem").first()).toBeVisible()
    await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
    await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  },
)

test(
  "J5: the keyboard selects a marker into its popover, Esc comes back, and the selection is announced",
  JOURNEY,
  async ({ page }) => {
    await page.goto(GHENT)
    await ready(page)
    // The first marker standing on its own, or on a phone at the 25% rule's zoom a cluster (the framing decides).
    const marker = map(page).locator(".map-marker:visible").first()
    const target = (await marker.count()) ? marker : map(page).locator(".map-cluster").first()
    await target.focus()
    await page.keyboard.press("Enter")
    if (!(await marker.count())) {
      // A cluster lists its shops; focus goes into the list, and Enter chooses one.
      await expect(popover(page).locator("li > button").first()).toBeFocused()
      await page.keyboard.press("Enter")
    }
    await expect(popover(page).getByRole("link", { name: /^View profile/ })).toBeFocused()
    const chosen = page.locator("[data-shop-card][aria-current='true']")
    const id = (await chosen.getAttribute("data-shop-card"))!
    const name = await map(page).locator(`[data-shop-id="${id}"]`).getAttribute("aria-label")
    expect(name).toMatch(/^\d+\. .+, .+$/) // "{n}. {shop}, {place}"
    await expect(map(page).locator("p[aria-live]")).toHaveText(`Selected: ${name}.`)
    await expect(page).toHaveURL(new RegExp(`select=${id}`))
    await page.keyboard.press("Escape")
    await expect(popover(page)).toHaveCount(0)
    await expect(target).toBeFocused()
    await expect(page).not.toHaveURL(/select=/)
  },
)

test("a select= link reopens its shop selected with its filters intact", async ({ page }) => {
  await page.goto(`${GHENT}&process=digital&select=${D(1)}`)
  await ready(page)
  await expect(card(page, D(1))).toHaveAttribute("aria-current", "true")
  await expect(popover(page)).toContainText("Demo Print House 01")
  await expect(page.getByRole("list", { name: "Applied filters" })).toContainText("Digital")
  await expect(page).toHaveURL(new RegExp(`process=digital.*select=${D(1)}`))
  await expectAccessible(page)
})

test("an unknown id and a suppressed listing's id make the very same page (K-11)", async ({
  page,
}, info) => {
  once(info)
  const read = async (id: string) => {
    await page.goto(`${GHENT}&select=${id}`)
    await ready(page)
    await expect(page.locator("[aria-current='true']")).toHaveCount(0)
    await expect(popover(page)).toHaveCount(0)
    return page.locator("main").innerHTML()
  }
  // D15 is suppressed in the fixtures; the other id was never used.
  const unknown = "0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f"
  expect(await read(D(15))).toBe(await read(unknown))
  // On the wire too: the same status, headers that matter and body (each id masked where the link is echoed).
  const raw = async (id: string) => {
    const response = await page.request.get(`${GHENT}&select=${id}`)
    return {
      status: response.status(),
      type: response.headers()["content-type"],
      cache: response.headers()["cache-control"],
      // Streamed chunks may arrive in either order, so the body is compared as its sorted lines.
      body: (await response.text())
        .replaceAll(id, "ID")
        .split(/\\n|\n/)
        .sort(),
    }
  }
  const [suppressed, never, again] = [await raw(D(15)), await raw(unknown), await raw(unknown)]
  expect({ ...suppressed, body: undefined }).toEqual({ ...never, body: undefined })
  // Next.js gives every response its own random keys, so two requests for one id differ a little: the suppressed id's
  // page may differ from the unknown id's by no more than that.
  const apart = (a: string[], b: string[]) => a.filter((line) => !b.includes(line)).length
  expect(apart(suppressed.body, never.body)).toBeLessThanOrEqual(apart(again.body, never.body))
})

test("the twins D18 and D19 stay selectable one by one at the closest zoom", async ({
  page,
}, info) => {
  once(info)
  await page.goto(GHENT)
  await ready(page)
  for (const twin of [18, 19]) {
    for (let i = 0; i < 6 && !(await popover(page).isVisible()); i++) {
      const before = page.url()
      await map(page)
        .locator(`.map-cluster[data-members~="${D(twin)}"]`)
        .first()
        .click()
      await expect
        .poll(async () => page.url() !== before || (await popover(page).isVisible()))
        .toBe(true)
    }
    await popover(page)
      .getByRole("button", { name: new RegExp(`^\\d+\\. Demo Twin ${twin},`) })
      .click()
    await expect(card(page, D(twin))).toHaveAttribute("aria-current", "true")
    await page.keyboard.press("Escape")
  }
})

test("attribution shows while the map loads, when it is ready, and when it fails", async ({
  page,
}, info) => {
  once(info)
  // Loading: hold the chunk that carries MapLibre.
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (body.includes("maplibregl-marker")) await held
    return route.fulfill({ response, body })
  })
  // Not the load event: under load the browser can ask for the held chunk before it fires, and then never fires it.
  await page.goto(GHENT, { waitUntil: "domcontentloaded" })
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "loading")
  await expect(map(page).getByText("Base map: Natural Earth (public domain)")).toBeVisible()
  release()
  await ready(page)
  await expect(map(page).locator(".maplibregl-ctrl-attrib")).toBeVisible()
  await expect(map(page).locator(".map-credit")).toHaveCount(0)
  // The route outlives the test otherwise: a late chunk would fetch after it ended.
  await page.unrouteAll({ behavior: "ignoreErrors" })
})

test("keyboard focus on a card brings its marker into view when the map was moved away", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "the follow toggle and the mouse pan are the wide layout's")
  await page.goto(GHENT)
  await ready(page)
  await page.getByRole("checkbox", { name: "Update results when the map moves" }).click()
  const canvas = map(page).locator(".maplibregl-canvas")
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 2000, box.y + box.height / 2, { steps: 10 })
  await page.mouse.up()
  const inMap = async () => {
    const [m, r] = await Promise.all([
      map(page)
        .locator(`[data-shop-id="${D(6)}"]`)
        .boundingBox(),
      map(page).boundingBox(),
    ])
    return Boolean(
      m &&
      r &&
      m.x >= r.x &&
      m.x + m.width <= r.x + r.width &&
      m.y >= r.y &&
      m.y + m.height <= r.y + r.height,
    )
  }
  expect(await inMap()).toBe(false)
  await card(page, D(6)).getByRole("link").first().focus()
  await expect.poll(inMap).toBe(true)
})

test("Esc in a cluster's list, and the popover's × from the keyboard, give focus back", async ({
  page,
}) => {
  await page.goto(GHENT)
  await ready(page)
  // A cluster that lists (phones at the 25% rule's zoom) or zooms: Enter, then Esc lands back on the map.
  const cluster = map(page).locator(".map-cluster").first()
  await cluster.focus()
  await page.keyboard.press("Enter")
  if (await popover(page).locator("li > button").count()) {
    await expect(popover(page).locator("li > button").first()).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(popover(page)).toHaveCount(0)
    await expect(cluster).toBeFocused()
  }
  // A marker's popover closed with its ×, by keyboard: focus goes back to the marker. Picked by name once the cluster's
  // zoom has settled, so it stays the same marker throughout.
  await still(page)
  const first = map(page).locator(".map-marker:visible").first()
  if (!(await first.count())) return // all in one cluster on this screen; covered above
  const marker = map(page).getByRole("button", {
    name: (await first.getAttribute("aria-label"))!,
    exact: true,
  })
  await marker.focus()
  await page.keyboard.press("Enter")
  await popover(page).locator(".maplibregl-popup-close-button").focus()
  await page.keyboard.press("Enter")
  await expect(popover(page)).toHaveCount(0)
  await expect(marker).toBeFocused()
})

test("Back brings back the selection that entry had, not the one on screen", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "a mouse pan is the wide layout's")
  await page.goto(GHENT)
  await ready(page)
  const markers = map(page).locator(".map-marker:visible")
  const first = (await markers.nth(0).getAttribute("data-shop-id"))!
  await markers.nth(0).click()
  await expect(page).toHaveURL(new RegExp(`select=${first}`))
  // Results follow a pan (a new history entry); then another shop is chosen there.
  const canvas = map(page).locator(".maplibregl-canvas")
  await canvas.scrollIntoViewIfNeeded()
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + box.height - 60)
  await page.mouse.down()
  await page.mouse.move(box.x + 60, box.y + box.height - 60, { steps: 4 })
  await page.mouse.up()
  await expect(page).toHaveURL(/bbox=/)
  const second = (await map(page)
    .locator(`.map-marker:visible:not([data-shop-id="${first}"])`)
    .first()
    .getAttribute("data-shop-id"))!
  // The marker whose id was read: the results can refresh after the pan, and `.first()` would then be another one.
  await map(page).locator(`.map-marker[data-shop-id="${second}"]`).click()
  await expect(page).toHaveURL(new RegExp(`select=${second}`))
  await page.goBack()
  await expect(page).not.toHaveURL(/bbox=/)
  await expect(card(page, first)).toHaveAttribute("aria-current", "true")
  await expect(page).toHaveURL(new RegExp(`select=${first}`))
})
