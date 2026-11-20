import type { Page } from "@playwright/test"
import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY, once } from "./helpers"

// Ticket 23 (FR-001, FR-003, FR-030; COPY §3; D-025): the landing states the promise, the place and the maker; its
// search, process chips and places lead into the atlas; its count is the published listings', never written in; the
// live preview loads over the static plate, and the page works without JavaScript. Every width, light and dark.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 1 })
test.afterAll(() => admin.end())

test("the promise, the place and the maker; accessible and without overflow", async ({
  page,
}, info) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Find the right print shop, not just the nearest one.",
  )
  const main = page.getByRole("main")
  await expect(main).toContainText("A field guide to print shops — starting in Belgium")
  await expect(main).toContainText(
    "Search by city, process or finishing. See who prints in-house, and go straight to the shop.",
  )
  await expect(
    main.getByRole("combobox", { name: "Search a city, print shop or specialty" }),
  ).toHaveAttribute("placeholder", "Ghent, risograph, foil…")
  await expect(main.getByRole("button", { name: "Search the atlas" })).toBeVisible()
  await expect(main).toContainText("Free. No account. Links go straight to each shop.")
  await expect(main).toContainText(
    "A project by PREPTA · Listings are never ranked by commercial affiliation",
  )
  await expect(main).toContainText("We're starting in Belgium. Help us map what we're missing.")
  await expect(main.getByRole("link", { name: "Add a shop" }).first()).toHaveAttribute(
    "href",
    "/add-shop",
  )
  await expect(page.getByText("Stack check")).toHaveCount(0)
  // The live preview over the static plate, and the way into the full map.
  const preview = main.getByRole("region", { name: "Preview of the atlas" })
  await expect(preview.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
  // Phones open on the map itself (ticket 35): the plate's way in shows from 768 px.
  if (!isPhone(info))
    await expect(preview.getByRole("link", { name: "Explore the map" })).toHaveAttribute(
      "href",
      "/explore",
    )
  // How the atlas works, and the way in for shops: nominate one, or sign in to claim one.
  const how = main.getByRole("region", { name: "How the atlas works" })
  await expect(how.getByRole("link", { name: "For shop owners" })).toHaveAttribute("href", "/login")
  await expect(how.getByRole("link", { name: "Add a shop" })).toHaveAttribute("href", "/add-shop")
  await expectNoOverflow(page)
  await expectAccessible(page)
})

test("from 1280 px, In this view lists the shops on the map and opens a profile", async ({
  page,
}, info) => {
  test.skip((info.project.use.viewport?.width ?? 0) < 1280, "the panel shows from 1280 px")
  await page.goto("/")
  const panel = page.getByRole("region", { name: "In this view" })
  await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
  await expect(panel).toContainText(/\d+ shops? match(es)? in this view/)
  const first = panel.getByRole("listitem").first().getByRole("link")
  const href = (await first.getAttribute("href"))!
  expect(href).toMatch(/^\/shops\/[a-z0-9-]+$/)
  await first.click()
  await expect(page).toHaveURL(href)
})

test("the count is the published listings', with the date of the newest change", async ({
  page,
}, info) => {
  once(info)
  const { rows } = await admin.query<{ n: number; last: string | null }>(
    `select count(*)::int as n, to_char(max(greatest(last_checked_at, last_owner_update_at, owner_confirmed_at)),
            'DD Mon YYYY') as last from public.public_shops`,
  )
  const { n, last } = rows[0]!
  await page.goto("/")
  // The fixtures are labelled demo data, and the line says so.
  await expect(page.getByRole("main")).toContainText(
    `${n} print shops mapped in Belgium · demo data · last updated ${last}`,
  )
})

test("search, a process and a place lead into the atlas", async ({ page }, info) => {
  once(info)
  await page.goto("/")
  const box = page.getByRole("combobox", { name: "Search a city, print shop or specialty" })
  // The suggestions lie over the page, nothing on top of them (the map follows the hero on phones).
  await box.fill("Gen")
  const option = page.getByRole("option").last()
  await expect(option).toBeVisible()
  const covered = await option.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return !(top && (el === top || el.contains(top)))
  })
  expect(covered).toBe(false)
  await box.fill("Ghent")
  await box.press("Escape")
  await page.getByRole("button", { name: "Search the atlas" }).click()
  await expect(page).toHaveURL(/\/explore\?q=Ghent$/)
  await expect(page.getByRole("main")).toContainText(/shops? within \d+ km of Ghent/)
  await page.goto("/")
  const chip = page.getByRole("list", { name: "Popular processes" }).getByRole("link").first()
  const href = (await chip.getAttribute("href"))!
  expect(href).toMatch(/^\/explore\?process=[a-z0-9_]+$/)
  await chip.click()
  await expect(page).toHaveURL(href)
  await page.goto("/")
  const ghent = page
    .getByRole("list", { name: "Start with a city" })
    .getByRole("link", { name: /^Ghent \d+ shops$/ })
  await expect(ghent).toHaveAttribute("href", "/places/be/ghent")
})

test("without JavaScript the landing still searches, and shows the plate", async ({
  browser,
}, info) => {
  once(info)
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto("/")
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
  await expect(
    page
      .getByRole("region", { name: "Preview of the atlas" })
      .locator("[data-shell-map] svg")
      .first(),
  ).toBeVisible()
  // What the atlas holds is in the page itself, not streamed in by JavaScript.
  await expect(
    page.getByRole("list", { name: "Popular processes" }).getByRole("link").first(),
  ).toBeVisible()
  await expect(page.getByRole("main")).toContainText(/\d+ print shops mapped in Belgium/)
  await page
    .getByRole("combobox", { name: "Search a city, print shop or specialty" })
    .fill("risograph")
  await page.getByRole("button", { name: "Search the atlas" }).click()
  await expect(page).toHaveURL(/\/explore\?q=risograph$/)
  await context.close()
})

test("the landing's title, description, canonical and link preview", async ({ page }, info) => {
  once(info)
  await page.goto("/")
  await expect(page).toHaveTitle("Print Shop Atlas: find print shops by place, process and craft")
  const meta = (name: string) =>
    page.locator(`meta[name="${name}"], meta[property="${name}"]`).first()
  const description =
    "Search by city, process or finishing. See who prints in-house, and go straight to the shop."
  await expect(meta("description")).toHaveAttribute("content", description)
  await expect(meta("og:title")).toHaveAttribute(
    "content",
    "Print Shop Atlas: find print shops by place, process and craft",
  )
  await expect(meta("og:description")).toHaveAttribute("content", description)
  await expect(meta("og:image")).toHaveAttribute("content", /\/opengraph-image/)
  // The site's origin: Next.js writes the root path without its slash.
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /^https?:\/\/[^/]+\/?$/,
  )
})

test("the headline or the plate is the largest paint; the map comes after", async ({
  page,
}, info) => {
  test.skip(
    isPhone(info),
    "measured on desktop and tablet; phones open on the live map (ticket 35)",
  )
  once(info)
  await page.goto("/")
  const largest = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries() as (PerformanceEntry & { element?: Element })[]
          const el = entries.at(-1)?.element
          resolve(el ? `${el.tagName.toLowerCase()}${el.closest("svg") ? ":svg" : ""}` : "none")
        }).observe({ type: "largest-contentful-paint", buffered: true })
      }),
  )
  expect(["h1", "svg:svg", "path:svg"]).toContain(largest)
})

// Visual evidence (ticket 23): desktop, portrait phone and landscape phone, light and dark, after the live map has
// loaded. Written to test-results/ on a normal run; to the tracked folder only with LANDING_EVIDENCE=1.
const SHOTS =
  process.env.LANDING_EVIDENCE === "1"
    ? "docs/review/evidence/23-landing"
    : "test-results/23-landing"
test("screenshots at desktop, portrait and landscape phone, light and dark", async ({
  browser,
}, info) => {
  once(info)
  test.setTimeout(120_000)
  for (const [name, viewport] of [
    ["desktop-1440", { width: 1440, height: 900 }],
    ["phone-390-portrait", { width: 390, height: 844 }],
    ["phone-844-landscape", { width: 844, height: 390 }],
  ] as const)
    for (const colorScheme of ["light", "dark"] as const) {
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: "reduce" })
      const page = await context.newPage()
      await page.goto("/")
      await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
      await page.screenshot({ path: `${SHOTS}/landing-${name}-${colorScheme}.png`, fullPage: true })
      await context.close()
    }
})

// Ticket 35 (FR-005, D-026, D-031; COMPONENT-STATES §3a): phones open the landing map-first in Explore's shells; the
// rest of the landing follows below; desktop is ticket 23's (the tests above).
const searchBox = (page: Page) =>
  page.getByRole("combobox", { name: "Search a city, print shop or specialty" })
const howTitle = (page: Page) => page.getByRole("heading", { name: "How the atlas works" })

test("portrait phones: the live map with the sheet at half, the compact headline and the search above it", async ({
  page,
}, info) => {
  test.skip(!isPhone(info), "the portrait shell is for phones")
  await page.goto("/")
  await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
  const shell = page.locator(".results-shell")
  await expect(shell).toHaveAttribute("data-snap", "half")
  const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!
  const search = (await searchBox(page).boundingBox())!
  const map = (await page.locator("[data-shell-map]").boundingBox())!
  const sheet = (await page.locator("[data-sheet]").boundingBox())!
  expect(h1.y).toBeLessThan(search.y)
  expect(search.y + search.height).toBeLessThanOrEqual(map.y + 1)
  // The map band at half: at least 45% of a screen 812px tall or more, 40% below (§3a).
  const screen = page.viewportSize()!.height
  expect((sheet.y - map.y) / screen).toBeGreaterThanOrEqual(screen >= 812 ? 0.45 : 0.4)
  await expect(page.locator("[data-shell-head] [role=status]")).toContainText(/shops? listed/)
  await expect(page.locator("[data-shell-list] [data-shop-card]").first()).toBeAttached()
  // The rest of the landing follows the shell, and a scroll over the headline moves the page (never trapped).
  await page.mouse.move(h1.x + 20, h1.y + 10)
  await page.mouse.wheel(0, 900)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await howTitle(page).scrollIntoViewIfNeeded()
  await expect(howTitle(page)).toBeInViewport()
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "landscape phones: the side panel, the search row first, then the compact headline and the results",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(
      !["1440x900-light", "1440x900-dark", "webkit-iphone-13"].includes(info.project.name),
      "the landscape viewports are set here: once per engine and theme",
    )
    for (const [w, h] of [
      [844, 390],
      [667, 375],
      [740, 360],
    ] as const) {
      await page.setViewportSize({ width: w, height: h })
      await page.goto("/")
      await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
      const shell = page.locator(".results-shell")
      await expect(shell).toHaveAttribute("data-land", "")
      await expect(shell).toHaveAttribute("data-view", "both")
      // The compact bar's visible "Search", the full label still the name (COMPONENT-STATES §2).
      await expect(searchBox(page)).toHaveAccessibleName("Search a city, print shop or specialty")
      await expect(page.locator("[data-search-label]")).toBeVisible()
      const search = (await searchBox(page).boundingBox())!
      const h1 = (await page.getByRole("heading", { level: 1 }).boundingBox())!
      const count = (await page.locator("[data-shell-head] [role=status]").boundingBox())!
      const list = (await page.locator("[data-shell-list]").boundingBox())!
      const region = (await page.locator("[data-shell-map]").boundingBox())!
      expect(search.y + search.height).toBeLessThanOrEqual(h1.y + 1)
      expect(h1.y + h1.height).toBeLessThanOrEqual(count.y + 1)
      expect(h1.x + h1.width).toBeLessThanOrEqual(list.x + list.width + 1)
      // Ticket 103: the map lies under the whole shell, the panel over its left side; what shows is the rest.
      expect((region.x + region.width - (list.x + list.width)) / w).toBeGreaterThanOrEqual(0.6)
      await expectNoOverflow(page)
      await howTitle(page).scrollIntoViewIfNeeded()
      await expect(howTitle(page)).toBeInViewport()
    }
    if (info.project.name !== "webkit-iphone-13") await expectAccessible(page)
  },
)

// Visual evidence (ticket 35): portrait and landscape phones, light and dark, with the live map loaded. Tracked only
// with LANDING_EVIDENCE=1.
const PHONE_SHOTS =
  process.env.LANDING_EVIDENCE === "1"
    ? "docs/review/evidence/35-landing-phone"
    : "test-results/35-landing-phone"
test("screenshots of the phone shells, portrait and landscape, light and dark", async ({
  browser,
}, info) => {
  once(info)
  test.setTimeout(120_000)
  for (const [name, viewport] of [
    ["portrait-390x844", { width: 390, height: 844 }],
    ["portrait-360x780", { width: 360, height: 780 }],
    ["landscape-844x390", { width: 844, height: 390 }],
    ["landscape-667x375", { width: 667, height: 375 }],
  ] as const)
    for (const colorScheme of ["light", "dark"] as const) {
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: "reduce" })
      const page = await context.newPage()
      await page.goto("/")
      await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
      await page.screenshot({ path: `${PHONE_SHOTS}/landing-${name}-${colorScheme}.png` })
      await context.close()
    }
})

test("short portrait phones: at half the count and the first card's title stay visible, the map band ≥ 40% (§3a)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390x844-light", "one project walks the sizes itself")
  for (const [width, height] of [
    [375, 560],
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.goto("/")
    await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
    await expect(page.locator(".results-shell")).toHaveAttribute("data-snap", "half")
    // Search, Filters and the icon submit share one row (§3a "Default").
    const search = (await searchBox(page).boundingBox())!
    const filters = (await page.locator("[data-filters-trigger]").boundingBox())!
    expect(Math.abs(filters.y + filters.height / 2 - (search.y + search.height / 2))).toBeLessThan(
      4,
    )
    const map = (await page.locator("[data-shell-map]").boundingBox())!
    const sheet = (await page.locator("[data-sheet]").boundingBox())!
    expect((sheet.y - map.y) / height, `${width}×${height} map band`).toBeGreaterThanOrEqual(0.4)
    await expect(page.locator("[data-shell-head] [role=status]")).toBeInViewport()
    const title = (await page
      .locator("[data-shell-list] [data-shop-card] h3")
      .first()
      .boundingBox())!
    expect(title.y + title.height, `${width}×${height} first title`).toBeLessThanOrEqual(height)
    await expectNoOverflow(page)
  }
})

test("from lg the plate stays in view while the left column scrolls (ticket 23)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "1280x800-light", "the sticky plate, at one desktop size")
  await page.goto("/")
  const plate = page.locator("[data-shell-map]")
  const start = (await plate.boundingBox())!.y
  expect(start).toBeGreaterThan(96 + 20)
  // Scrolled past its sticky top (lg:top-24, 96px) it stays there; carried with the page it would be 20px above.
  await page.evaluate((by) => window.scrollTo(0, by), start - 96 + 20)
  await expect.poll(async () => Math.round((await plate.boundingBox())!.y)).toBe(96)
})

test("without JavaScript phones get the framed plate, then the count and the cards", async ({
  browser,
}, info) => {
  test.skip(info.project.name !== "390x844-light", "once, at a phone size")
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  await page.goto("/")
  const plate = (await page.locator("[data-shell-map]").boundingBox())!
  const count = page.locator("[data-shell-head] [role=status]")
  await expect(count).toContainText(/shops? listed/)
  const card = page.locator("[data-shell-list] [data-shop-card]").first()
  await expect(card).toBeVisible()
  expect((await count.boundingBox())!.y).toBeGreaterThanOrEqual(plate.y + plate.height)
  await expectNoOverflow(page)
  await context.close()
})

// D-072 (owner, 2026-11-15): the landing keeps the stable total; a viewport count says it is one; moving the map never
// moves the headline or the lede. Each branch first proves the map moved (a marker's place on screen changed).
test("moving the map keeps the total and the headline still; only the view's own count follows it", async ({
  page,
}, info) => {
  test.skip(
    !["390x844-light", "1440x900-light"].includes(info.project.name),
    "a phone and the desktop panel",
  )
  await page.goto("/")
  await expect(page.locator(".atlas-map[data-state='ready']")).toBeAttached({ timeout: 15_000 })
  const h1 = page.getByRole("heading", { level: 1 })
  const lede = page.getByRole("main").locator("p").first()
  const [h1Before, ledeBefore] = [(await h1.boundingBox())!, (await lede.boundingBox())!]
  const total = page.locator("[data-shell-head] [role=status]")
  const totalText = (await total.textContent())!
  expect(totalText).toMatch(/shops? listed/) // the stable total, never "in this view"
  expect(totalText).not.toMatch(/in this view/)
  const marker = page.locator(".atlas-map .map-marker").first()
  const markerBefore = (await marker.boundingBox())!
  const moved = async () =>
    expect
      .poll(async () => {
        const now = await marker.boundingBox()
        return !now || Math.abs(now.x - markerBefore.x) + Math.abs(now.y - markerBefore.y) > 20
      })
      .toBe(true)
  if (info.project.name.startsWith("390")) {
    const canvas = (await page.locator(".atlas-map .maplibregl-canvas").boundingBox())!
    const [x, y] = [canvas.x + canvas.width / 2, canvas.y + canvas.height / 3]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x - 120, y + 40, { steps: 8 })
    await page.mouse.up()
    await moved()
  } else {
    const panel = page.getByRole("region", { name: "In this view" })
    const inView = panel.getByText(/shops? match(es)? in this view/)
    const count = async () => Number((await inView.textContent())!.match(/\d+/)![0])
    await expect(inView).toBeVisible() // the viewport's own count, labelled as such
    await expect(panel).not.toContainText(/shops? listed/)
    const before = await count()
    for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Zoom in" }).click()
    await moved()
    // Belgium at first; four zooms in about its middle leave shops out: the view's count follows the view.
    await expect.poll(count).toBeLessThan(before)
  }
  await expect(total).toHaveText(totalText)
  expect((await h1.boundingBox())!).toEqual(h1Before)
  expect((await lede.boundingBox())!).toEqual(ledeBefore)
})
