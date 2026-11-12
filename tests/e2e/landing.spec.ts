import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, once } from "./helpers"

// Ticket 23 (FR-001, FR-003, FR-030; COPY §3; D-025): the landing states the promise, the place and the maker; its
// search, process chips and places lead into the atlas; its count is the published listings', never written in; the
// live preview loads over the static plate, and the page works without JavaScript. Every width, light and dark.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 1 })
test.afterAll(() => admin.end())

test("the promise, the place and the maker; accessible and without overflow", async ({ page }) => {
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
  const option = page.getByRole("option").first()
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
    page.getByRole("region", { name: "Preview of the atlas" }).locator("svg").first(),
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
  test.skip(isPhone(info), "measured on desktop and tablet; phones stack the hero over the plate")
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
