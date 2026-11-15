import type { BrowserContext, Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { JOURNEY } from "./helpers"

// Ticket 27 (FR-012; COPY §5 "Use my location"; COMPONENT-STATES §3a "Controls"; docs/05): the browser is asked only
// on a press; the position is rounded to 2 decimals before anything leaves the page; a refusal hands over to the search
// box with a message. The position is emulated (Chromium and WebKit).
const AT = { latitude: 51.05432, longitude: 3.72578 }

/** Counts the page's calls to the Geolocation API (a call is what makes a browser ask). */
const countAsks = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { asks: number }
    w.asks = 0
    const geo = navigator.geolocation
    const ask = geo.getCurrentPosition.bind(geo)
    const watch = geo.watchPosition.bind(geo)
    geo.getCurrentPosition = (...args) => (w.asks++, ask(...args))
    geo.watchPosition = (...args) => (w.asks++, watch(...args))
  })
const asks = (page: Page) => page.evaluate(() => (window as unknown as { asks: number }).asks)
const ready = (page: Page) =>
  expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", { timeout: 20_000 })
/** Every decimal number in `text` with more than 2 decimals that lies near the emulated position. */
const precise = (text: string) =>
  [...decodeURIComponent(text).matchAll(/\d+\.\d{3,}/g)]
    .map((m) => Number(m[0]))
    .filter((n) => Math.abs(n - AT.latitude) < 0.2 || Math.abs(n - AT.longitude) < 0.2)

async function located(context: BrowserContext, allow: boolean) {
  if (allow) {
    await context.grantPermissions(["geolocation"])
    await context.setGeolocation(AT)
  } else await context.clearPermissions()
}

test(
  "no prompt without a press: Explore and the landing load without asking",
  JOURNEY,
  async ({ page }) => {
    await countAsks(page)
    for (const path of ["/explore?place=ghent", "/"]) {
      await page.goto(path)
      await ready(page)
      await expect(page.getByRole("button", { name: "Use my location" })).toBeVisible()
      expect(await asks(page), path).toBe(0)
    }
  },
)

test(
  "allowed: results around the visitor, in 2 decimals in the link and every request",
  JOURNEY,
  async ({ page, context }) => {
    await located(context, true)
    const requests: string[] = []
    page.on("request", (r) => requests.push(r.url()))
    await page.goto("/explore?place=ghent&process=digital&sort=distance")
    await ready(page)
    await page.getByRole("button", { name: "Use my location" }).click()
    await expect(page).toHaveURL(/bbox=/)
    const url = new URL(page.url())
    expect(url.searchParams.get("bbox")).toBe("3.68,51.02,3.78,51.08")
    expect(url.searchParams.get("process")).toBe("digital") // the filters stay; the place gives way
    expect(url.searchParams.get("place")).toBeNull()
    expect(url.searchParams.get("sort")).toBeNull() // a distance order needs the place it gave up
    await expect(page.getByRole("main")).not.toContainText("weren't recognised")
    await expect(
      page
        .getByRole("main")
        .getByRole("status")
        .filter({ hasText: /\d+ shops?/ })
        .first(),
    ).toBeVisible()
    for (const request of requests) expect(precise(request), request).toEqual([])
    // The scope is labelled, and widens in one step (D-071).
    expect(url.searchParams.get("near")).toBe("1")
    const main = page.getByRole("main")
    await expect(main.getByText(/^Near you: a view about 7 km across/)).toBeVisible()
    await main.getByRole("link", { name: "Widen the search" }).click()
    await expect(page).toHaveURL(/bbox=3\.63%2C50\.99%2C3\.83%2C51\.11/)
    await expect(main.getByText(/^Near you: a view about 14 km across/)).toBeVisible()
    // Filters come and go; the view stays a near-me view, labelled (Clear all keeps the view, as it keeps the text).
    await page.goto(`${page.url()}&inHouse=1`)
    await main.getByRole("link", { name: "Clear all" }).click()
    await expect(page).not.toHaveURL(/inHouse=/)
    expect(new URL(page.url()).searchParams.get("near")).toBe("1")
    await expect(main.getByText(/^Near you: a view about 14 km across/)).toBeVisible()
  },
)

test(
  "unavailable: the same message and focus when the browser has no position to give",
  JOURNEY,
  async ({ page }) => {
    await page.addInitScript(() => {
      navigator.geolocation.getCurrentPosition = (_ok, fail) =>
        fail?.({ code: 2, message: "unavailable" } as GeolocationPositionError)
    })
    await page.goto("/explore?place=ghent")
    await ready(page)
    await page.getByRole("button", { name: "Use my location" }).click()
    await expect(
      page.getByText("Your location isn’t available. Type a city or postal code instead."),
    ).toBeVisible()
    await expect(
      page.getByRole("combobox", { name: /Shop name, city or postal code/ }),
    ).toBeFocused()
  },
)

test(
  "nothing nearby: the empty view says so, labelled, with ways to widen",
  JOURNEY,
  async ({ page, context }) => {
    await context.grantPermissions(["geolocation"])
    await context.setGeolocation({ latitude: 49.68321, longitude: 5.81665 }) // Arlon: no listing near
    await page.goto("/explore?place=ghent")
    await ready(page)
    await page.getByRole("button", { name: "Use my location" }).click()
    await expect(page).toHaveURL(/near=1/)
    const main = page.getByRole("main")
    await expect(main).toContainText("No shops in this view")
    await expect(main.getByText(/^Near you: a view about 7 km across/)).toBeVisible()
    await expect(main.getByRole("link", { name: "Widen the search" })).toBeVisible()
    await expect(main.getByRole("link", { name: /^Show all/ })).toBeVisible()
  },
)

test(
  "refused: a message, and the search box takes focus",
  JOURNEY,
  async ({ page, context }, info) => {
    // Firefox under automation leaves a refused prompt open (no answer ever comes); Chromium and WebKit refuse it.
    test.skip(
      info.project.name === "firefox-1280x800",
      "Firefox automation never answers a refused prompt",
    )
    await located(context, false)
    await page.goto("/explore?place=ghent")
    await ready(page)
    await page.getByRole("button", { name: "Use my location" }).click()
    // Some browsers never answer a refused prompt: the request's own 10-second timeout ends it.
    await expect(
      page.getByText("Your location isn’t available. Type a city or postal code instead."),
    ).toBeVisible({ timeout: 15_000 })
    await expect(
      page.getByRole("combobox", { name: /Shop name, city or postal code/ }),
    ).toBeFocused()
    expect(new URL(page.url()).searchParams.get("bbox")).toBeNull()
  },
)
