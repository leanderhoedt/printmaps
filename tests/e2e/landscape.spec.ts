import type { Locator, Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, recordShifts, shiftsSoFar } from "./helpers"

// Ticket 34 (FR-005, D-031; COMPONENT-STATES §3a; TEST-SEAMS J10 landscape): landscape phones get the side panel on the
// left and the live map on the right, as the validated prototype. One project per engine runs it (the viewports are set
// here); screenshots go to docs/review/evidence/34-landscape/ in the evidence run.
const EXPLORE = "/explore?place=ghent"
const NEAR_ME = "/explore?bbox=3.65,51.0,3.8,51.1&near=1"
const SPLIT = [
  [844, 390],
  [667, 375],
  [740, 360],
  [844, 340], // browser chrome, still room for both: the prototype splits too (map box 157px, interaction-results.txt)
] as const
const CHROME = [
  [667, 325],
  [740, 304],
  [568, 270],
] as const

const shell = (page: Page) => page.locator(".results-shell")
const box = async (l: Locator) => (await l.boundingBox())!
const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

async function open(page: Page, width: number, height: number, url = EXPLORE) {
  // Only when the page is not already that size: the split tests make their page at it (see below).
  const now = page.viewportSize()
  if (now?.width !== width || now?.height !== height) await page.setViewportSize({ width, height })
  await page.goto(url)
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
}

test.describe("landscape side panel", () => {
  test.beforeEach(({}, info) => {
    test.skip(
      !["1440x900-light", "1440x900-dark", "webkit-iphone-13"].includes(info.project.name),
      "the landscape viewports are set here: once per engine and theme",
    )
  })

  for (const [w, h] of SPLIT)
    test.describe(`${w}×${h}`, () => {
      // Ticket 97: the page is made at this size. Google Chrome under Playwright, given a new size after its page was
      // made at another (setViewportSize: a DevTools metrics override), sent the first wheel over the panel to the page
      // in 18 of 100 runs; after a real window resize, 0 of 100 (docs/review/evidence/97-landscape-wheel).
      test.use({ viewport: { width: w, height: h } })
      test(
        "the panel and the map side by side, the map at least 60%, nothing overlapping",
        JOURNEY,
        async ({ page }, info) => {
          await open(page, w, h)
          await expect(shell(page)).toHaveAttribute("data-land", "")
          await expect(shell(page)).toHaveAttribute("data-view", "both")
          const list = await box(page.locator("[data-shell-list]"))
          const region = await box(page.locator("[data-shell-map]"))
          // Ticket 103: the map lies under the whole shell and the panel over its left side; what shows is the rest.
          const map = {
            ...region,
            x: list.x + list.width,
            width: region.x + region.width - (list.x + list.width),
          }
          expect(list.width).toBeGreaterThanOrEqual(247)
          expect(list.width).toBeLessThanOrEqual(321)
          expect(map.width / w).toBeGreaterThanOrEqual(0.6)
          // The panel covers that side: nothing of the map's own controls under it.
          for (const control of [".maplibregl-ctrl-group", ".maplibregl-ctrl-attrib"])
            expect((await box(page.locator(control).first())).x, control).toBeGreaterThanOrEqual(
              map.x,
            )
          // The search row heads the panel; Filters and the switch sit on the map beside it, clear of the zoom.
          const search = await box(
            page.locator("[data-shell-search] input:not([type=hidden])").first(),
          )
          const filters = await box(page.locator("[data-filters-trigger]"))
          const views = await box(page.locator("[data-view-switch]"))
          const zoom = await box(page.locator(".maplibregl-ctrl-group").first())
          expect(search.x + search.width).toBeLessThanOrEqual(list.x + list.width + 1)
          for (const [a, b] of [
            [search, filters],
            [filters, views],
            [views, zoom],
            [filters, zoom],
          ] as const)
            expect(overlaps(a, b)).toBe(false)
          expect(filters.x).toBeGreaterThanOrEqual(map.x)
          // The first card shows its first capability with its evidence label.
          const card = page.locator("[data-shop-card]").first()
          await expect(card.locator("[data-capabilities] > li").first()).toBeVisible()
          await expect(
            card.locator("[data-capabilities] > li").first().locator(".t-label"),
          ).toBeVisible()
          // The compact bar keeps its visible inline label (COMPONENT-STATES §2), inside the field's left edge.
          await expect(
            page.locator("[data-shell-search]").getByRole("combobox"),
          ).toHaveAccessibleName("Search Shop name, city or postal code")
          const label = await box(page.locator("[data-shell-search] [data-search-label]"))
          expect(label.width).toBeGreaterThan(0)
          expect(label.x).toBeGreaterThanOrEqual(search.x)
          expect(label.y).toBeGreaterThanOrEqual(search.y)
          // Touch screens keep 44px targets in the compact cards.
          if (info.project.name === "webkit-iphone-13")
            for (const link of await card.locator("a").all())
              expect((await box(link)).height).toBeGreaterThanOrEqual(44)
          // Scrolling the panel never pans the map. Measured again once the panel is a scroll box (under load the layout
          // may still be settling when the first measures were taken).
          const before = page.url()
          const panel = page.locator("[data-shell-list]")
          await expect
            .poll(() => panel.evaluate((el) => el.scrollHeight > el.clientHeight + 50))
            .toBe(true)
          if (info.project.name === "webkit-iphone-13")
            // Mobile WebKit has no wheel: the panel scrolls as a touch would move it.
            await panel.evaluate((el) => el.scrollBy(0, 400))
          let under = ""
          if (info.project.name !== "webkit-iphone-13") {
            const now = await box(panel)
            const [x, y] = [now.x + now.width / 2, now.y + now.height / 2]
            // What takes the wheel, for the message if the page moves (an intermittent failure under load at 844×340).
            under = await page.evaluate(
              ([px, py]) => {
                const el = document.elementFromPoint(px!, py!)
                const shell = document.querySelector<HTMLElement>(".results-shell")
                return `${el?.tagName}.${el?.className} at ${px},${py} view=${shell?.dataset.view} cramped=${shell?.dataset.cramped} inList=${!!el?.closest("[data-shell-list]")}`
              },
              [x, y],
            )
            await page.mouse.move(x, y)
            await page.mouse.wheel(0, 400)
          }
          await page.waitForTimeout(600)
          expect(page.url()).toBe(before)
          // …nor the page: the panel's list took it.
          expect(await page.evaluate(() => window.scrollY), under).toBe(0)
          expect(
            await page.locator("[data-shell-list]").evaluate((el) => el.scrollTop),
          ).toBeGreaterThan(0)
          await expectNoOverflow(page)
          if (info.project.name !== "webkit-iphone-13") await expectAccessible(page)
          if (process.env.LANDSCAPE_EVIDENCE && info.project.name.startsWith("1440"))
            await page.screenshot({
              path: `docs/review/evidence/34-landscape/explore-${w}x${h}-${info.project.name.endsWith("dark") ? "dark" : "light"}.png`,
            })
        },
      )
    })

  // Ticket 103: the panel (or, where it is cramped, the full map) is there from the first paint; nothing moves when the
  // page starts running or its map gets ready.
  for (const [w, h] of [...SPLIT, ...CHROME])
    test.describe(`${w}×${h}, loading`, () => {
      test.use({ viewport: { width: w, height: h } })
      test("Explore and the landing load without moving: layout shifts sum under 0.05", async ({
        page,
      }) => {
        await recordShifts(page)
        const loads = async (label: string) => {
          // "Use my location" adds two notes over the list: a taller head, which the page may find too tall.
          for (const url of [EXPLORE, "/", NEAR_ME]) {
            await open(page, w, h, url)
            await page.waitForTimeout(1_000) // a late font or the map's first frame
            const { sum, moved } = await shiftsSoFar(page)
            expect(sum, `${label} ${url}: ${moved}`).toBeLessThan(0.05)
          }
        }
        await loads("")
        // A notched phone's bottom safe area (21px), there from the first paint as on the phone.
        await page.addInitScript(() =>
          new MutationObserver((_, observer) => {
            if (!document.documentElement) return
            document.documentElement.style.setProperty("--inset-b", "21px")
            observer.disconnect()
          }).observe(document, { childList: true, subtree: true }),
        )
        await loads("with a 21px bottom inset:")
      })
    })

  // The panel's layout comes with the page's own main, not with the results shell, which the browser parses after the
  // search row: a paint between the two (a slow machine's parser yields there; CI, 2026-12-07, shifts of 0.1) would
  // draw the plain layout first and then move the search row into the panel. Here the page arrives without the shell
  // and its scripts, as that first paint sees it: the search row is where it is on the complete page.
  for (const [url, shellStart] of [
    [EXPLORE, /<section aria-labelledby="results"/],
    ["/", /<section[^>]*data-landing-map/],
  ] as const)
    test.describe(`before the shell is parsed, ${url}`, () => {
      test.use({ viewport: { width: 844, height: 390 } })
      test("the search row is already in the panel", async ({ page }) => {
        await open(page, 844, 390, url)
        const search = page.locator("[data-shell-search]")
        const placed = await box(search)
        await page.route("**/_next/static/chunks/*.js", (route) => route.abort())
        await page.route(
          (target) => target.pathname === new URL(url, "http://localhost").pathname,
          async (route) => {
            const response = await route.fetch()
            const html = await response.text()
            await route.fulfill({ response, body: html.slice(0, html.search(shellStart)) })
          },
        )
        await page.goto(url, { waitUntil: "domcontentloaded" })
        await expect(page.locator(".results-shell")).toHaveCount(0)
        expect(await box(search)).toEqual(placed)
      })
    })

  // Ticket 103: the map lies under the whole shell, so what opens on it keeps clear of the panel.
  test.describe("844×390, over the map", () => {
    test.use({ viewport: { width: 844, height: 390 } })
    test("a marker's popover opens beside the panel, never under it", async ({ page }) => {
      await open(page, 844, 390)
      const panel = await box(page.locator("[data-shell-list]"))
      const markers = await page.locator(".map-marker:visible").all()
      const xs = await Promise.all(markers.map(async (m) => (await box(m)).x))
      // The marker nearest the panel: its popover has the least room.
      await markers[xs.indexOf(Math.min(...xs))]!.click()
      const popover = page.locator(".maplibregl-popup")
      await expect(popover).toBeVisible()
      expect((await box(popover)).x).toBeGreaterThanOrEqual(panel.x + panel.width)
    })
    test("while the map loads, its credit shows beside the panel (ticket 18), at 667×375 too", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 667, height: 375 })
      // The page's scripts held back: the server's layout with the loading credit.
      let release = () => {}
      const held = new Promise<void>((resolve) => (release = resolve))
      await page.route("**/_next/static/chunks/*.js", async (route) => {
        await held
        await route.continue()
      })
      await page.goto(EXPLORE, { waitUntil: "domcontentloaded" })
      const credit = page.locator(".map-credit")
      await expect(credit).toBeVisible()
      const panel = await box(page.locator("[data-shell-list]"))
      expect((await box(credit)).x).toBeGreaterThanOrEqual(panel.x + panel.width)
      release()
    })
    test("when the map cannot load, its note shows beside the panel", async ({ page }) => {
      // Fail the chunk that carries MapLibre, as a blocker or a broken CDN would (map.spec.ts).
      await page.route("**/_next/static/chunks/*.js", async (route) => {
        const response = await route.fetch()
        const body = await response.text()
        if (body.includes("maplibregl-marker")) return route.abort()
        return route.fulfill({ response, body })
      })
      await page.goto(EXPLORE)
      const note = page.locator("[data-map-unavailable]")
      await expect(note).toContainText("Map unavailable right now.")
      const panel = await box(page.locator("[data-shell-list]"))
      expect((await box(note)).x).toBeGreaterThanOrEqual(panel.x + panel.width)
      await expect(page.locator("[data-shop-card]").first()).toBeVisible()
    })
  })

  // Ticket 103: the panel's CSS knows scripts run from the page (no `<noscript>` style in its main): without them the
  // plain layout stays, its search row in the page and its filter form whole.
  test.describe("844×390 without JavaScript", () => {
    test.use({ viewport: { width: 844, height: 390 }, javaScriptEnabled: false })
    test("Explore and the landing keep the plain layout: no side panel, nothing overflowing", async ({
      page,
    }) => {
      for (const url of [EXPLORE, "/"]) {
        await page.goto(url)
        expect(
          await page.locator("[data-shell-search]").evaluate((el) => getComputedStyle(el).position),
          url,
        ).not.toBe("absolute")
        expect(
          await shell(page).evaluate((el) => getComputedStyle(el).gridTemplateAreas),
          url,
        ).not.toContain("list map")
        await expectNoOverflow(page)
      }
      await page.goto(EXPLORE)
      await expect(page.getByRole("form", { name: "Filters" })).toBeVisible()
      await expect(page.locator("[data-shop-card]").first()).toBeVisible()
    })
  })

  for (const [w, h] of CHROME)
    test(`${w}×${h} (browser chrome): the full map, Map | List between full views, never "0 shops"`, async ({
      page,
    }) => {
      await open(page, w, h)
      await expect(shell(page)).toHaveAttribute("data-view", "map")
      await expect(page.locator("[data-shell-head] [role=status]").first()).not.toContainText(/^0 /)
      // The hidden panel leaves the keyboard order: from the switch, Tab goes on to the map, never to a hidden card.
      await page.getByRole("button", { name: "List", exact: true }).focus()
      await page.keyboard.press("Tab")
      expect(
        await page.evaluate(
          () => !!document.activeElement?.closest("[data-shell-list], [data-shell-head]"),
        ),
      ).toBe(false)
      await page.getByRole("button", { name: "List", exact: true }).click()
      await expect(shell(page)).toHaveAttribute("data-view", "list")
      await expect(page.locator("[data-shop-card]").first()).toBeVisible()
      await page.getByRole("button", { name: "Map", exact: true }).click()
      await expect(shell(page)).toHaveAttribute("data-view", "map")
    })

  test("Map | List expands either side and returns to both; the list view is in the link", async ({
    page,
  }, info) => {
    await open(page, 844, 390)
    const views = page.locator("[data-view-switch]")
    await expect(views.getByRole("button", { pressed: true })).toHaveCount(0) // both show
    await views.getByRole("button", { name: "List", exact: true }).click()
    await expect(shell(page)).toHaveAttribute("data-view", "list")
    await expect(page).toHaveURL(/view=list/)
    await expect(page.locator("[data-shell-map]")).toBeHidden()
    if (info.project.name !== "webkit-iphone-13") await expectAccessible(page)
    if (process.env.LANDSCAPE_EVIDENCE && info.project.name === "1440x900-light")
      await page.screenshot({ path: "docs/review/evidence/34-landscape/explore-844x390-list.png" })
    await views.getByRole("button", { name: "List", exact: true }).click()
    await expect(shell(page)).toHaveAttribute("data-view", "both")
    await expect(page).not.toHaveURL(/view=list/)
    await views.getByRole("button", { name: "Map", exact: true }).click()
    await expect(shell(page)).toHaveAttribute("data-view", "map")
    await expect(page.locator("[data-shell-list]")).toBeHidden()
    // The live count stays exposed to screen readers (getByRole skips what is hidden from them).
    await expect(page.locator("[data-shell-head]").getByRole("status")).toHaveCount(1)
  })

  // R-103 (owner 2026-11-22): a List view chosen earlier in the tab no longer switches a fresh Explore link after its
  // first paint (it moved 0.27–0.43): a link without a view opens both sides, as the server lays it out.
  test(
    "List chosen earlier: a search keeps it, a fresh link without a view opens both sides without moving",
    JOURNEY,
    async ({ page, browserName }) => {
      await recordShifts(page)
      await open(page, 844, 390)
      const views = page.locator("[data-view-switch]")
      await views.getByRole("button", { name: "List", exact: true }).click()
      await expect(shell(page)).toHaveAttribute("data-view", "list")
      // The next search keeps the view on show: it goes in the search's link.
      const search = page.getByRole("combobox", { name: "Shop name, city or postal code" })
      await search.fill("antwerp")
      await search.press("Enter")
      await page.waitForURL((url) => url.searchParams.get("q") === "antwerp")
      await expect(page).toHaveURL(/view=list/)
      await expect(shell(page)).toHaveAttribute("data-view", "list")
      await open(page, 844, 390)
      await expect(shell(page)).toHaveAttribute("data-view", "both")
      // Only Chromium reports layout shifts (elsewhere the sum is 0 by construction); a second for a late font.
      if (browserName === "chromium") {
        await page.waitForTimeout(1_000)
        const { sum, moved } = await shiftsSoFar(page)
        expect(sum, moved).toBeLessThan(0.05)
      }
    },
  )

  test("with 47/47/21 safe-area insets the controls, the logo and the Filters sheet stay clear", async ({
    page,
  }) => {
    await open(page, 844, 390)
    await page.evaluate(() => {
      const root = document.documentElement.style
      root.setProperty("--inset-l", "47px")
      root.setProperty("--inset-r", "47px")
      root.setProperty("--inset-b", "21px")
    })
    await page.waitForTimeout(300)
    const w = 844
    for (const selector of [
      ".site-header a[href='/']",
      "[data-shell-search] input:not([type=hidden])",
      "[data-shell-list] [data-shop-card]",
    ]) {
      const b = await box(page.locator(selector).first())
      expect(b.x, selector).toBeGreaterThanOrEqual(47)
    }
    for (const selector of [".maplibregl-ctrl-group", ".maplibregl-ctrl-attrib"]) {
      const b = await box(page.locator(selector).first())
      expect(b.x + b.width, selector).toBeLessThanOrEqual(w - 47 + 1)
    }
    await page.locator("[data-filters-trigger]").click()
    const sheet = await box(page.locator('[data-slot="sheet-content"] h2').first())
    expect(sheet.x).toBeGreaterThanOrEqual(47)
  })

  test(
    "rotating keeps the same map, the search, the filters and the selection",
    JOURNEY,
    async ({ page }) => {
      await open(page, 390, 844, `${EXPLORE}&process=offset`)
      // The same map: its canvas stays the very element (a new map would make a new one).
      await page.evaluate(() => {
        ;(window as unknown as { canvas: Element }).canvas =
          document.querySelector(".maplibregl-canvas")!
      })
      const same = () =>
        page.evaluate(
          () =>
            document.querySelector(".maplibregl-canvas") ===
            (window as unknown as { canvas: Element }).canvas,
        )
      const marker = page.locator(".map-marker:visible").first()
      await marker.click()
      await expect(page).toHaveURL(/select=/)
      const selected = new URL(page.url()).searchParams.get("select")
      await page.setViewportSize({ width: 844, height: 390 })
      await expect(shell(page)).toHaveAttribute("data-land", "")
      expect(await same()).toBe(true)
      // The controls follow the layout: zoom top right, the credit bottom right.
      await expect(page.locator(".maplibregl-ctrl-top-right .maplibregl-ctrl-zoom-in")).toHaveCount(
        1,
      )
      await expect(
        page.locator(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-attrib"),
      ).toHaveCount(1)
      const url = new URL(page.url())
      expect(url.searchParams.get("place")).toBe("ghent")
      expect(url.searchParams.get("process")).toBe("offset")
      expect(url.searchParams.get("select")).toBe(selected)
      // Back to a compact portrait phone: the zoom joins the switch row, the credit goes under the scale, clear of it.
      await page.setViewportSize({ width: 375, height: 667 })
      await expect(shell(page)).toHaveAttribute("data-snap", /half|peek|full/)
      expect(await same()).toBe(true)
      await expect(
        page.locator(".maplibregl-ctrl-bottom-right .maplibregl-ctrl-zoom-in"),
      ).toHaveCount(1)
      await expect(
        page.locator(".maplibregl-ctrl-bottom-left .maplibregl-ctrl-attrib"),
      ).toHaveCount(1)
      const views = await box(page.locator("[data-view-switch]"))
      const credit = await box(page.locator(".maplibregl-ctrl-attrib"))
      expect(overlaps(views, credit)).toBe(false)
    },
  )

  test("a notice heads the panel below the search row, and Filters counts its filters", async ({
    page,
  }) => {
    await open(page, 844, 390, "/explore?q=digital+ghent")
    const notice = page.locator("[data-notice-band]")
    await expect(notice).toBeVisible()
    const row = await box(page.locator("[data-shell-search]"))
    const band = await box(notice)
    const count = await box(page.locator("[data-shell-head] [role=status]").first())
    expect(band.y).toBeGreaterThanOrEqual(row.y + row.height - 1)
    expect(count.y).toBeGreaterThanOrEqual(band.y + band.height - 1)
    // Filters and the switch share the row over the map.
    const filters = await box(page.locator("[data-filters-trigger]"))
    const views = await box(page.locator("[data-view-switch]"))
    expect(Math.abs(filters.y - views.y)).toBeLessThanOrEqual(1)
    await expect(page.locator("[data-filters-badge]")).toBeVisible()
    await expect(page.locator("[data-filters-badge]")).toHaveText("1")
    await expectAccessible(page)
  })

  test("a window wider than tall but over 500px tall gets the sheet, as a phone in portrait (700×600)", async ({
    page,
  }) => {
    await open(page, 700, 600)
    await expect(shell(page)).toHaveAttribute("data-snap", "half")
    await expect(page.locator("[data-sheet]")).toHaveCSS("position", "absolute")
    await expectNoOverflow(page)
  })

  test("a wide short window keeps the map filling its side (1280×480)", async ({ page }) => {
    await open(page, 1280, 480)
    await expect(shell(page)).toHaveAttribute("data-land", "")
    expect((await box(page.locator("[data-shell-map]"))).height).toBeGreaterThan(300)
  })

  test("tablets keep the tablet layout, without overlaps, in portrait and landscape", async ({
    page,
  }) => {
    for (const [w, h] of [
      [768, 1024],
      [1024, 768],
    ] as const) {
      await open(page, w, h)
      await expect(shell(page)).not.toHaveAttribute("data-land", "")
      await expectNoOverflow(page)
    }
  })
})
