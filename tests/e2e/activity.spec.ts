import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 44 (FR-033, J7; TEST-SEAMS S9, scenario 12): public pages set no cookie and ask no other origin, and the
// browser's activity beacon sends exactly an event and its dimension, nothing else: never the searched place or a
// query. Changing a filter does not count the search again. (That the database stores the counts:
// tests/integration/activity.test.ts.)

/** Every beacon this page sends, as its JSON body. */
function beacons(page: Page) {
  const bodies: unknown[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/activity") bodies.push(request.postDataJSON())
  })
  return bodies
}

test("J7: public pages set no cookie and ask no other origin", async ({ page }, info) => {
  once(info)
  const origins = new Set<string>()
  page.on("request", (request) => origins.add(new URL(request.url()).origin))
  for (const path of [
    "/",
    "/about",
    "/methodology",
    "/press",
    "/add-shop",
    "/explore?place=ghent",
    "/places/be/ghent",
    "/capabilities/digital",
    "/shops/demo-print-house-01",
  ]) {
    await page.goto(path)
    await page.waitForLoadState("networkidle")
  }
  expect(await page.context().cookies()).toEqual([])
  expect([...origins].filter((o) => o !== new URL(page.url()).origin)).toEqual([])
})

test("the beacon sends an event and a dimension only: a search, its filters once each, a card's website click and a profile from the search", async ({
  page,
}, info) => {
  once(info)
  const sent = beacons(page)
  await page.goto("/explore?place=ghent&process=digital")
  await expect(page.locator("[data-shop-card]").first()).toBeVisible()
  await expect
    .poll(() => sent)
    .toEqual(
      expect.arrayContaining([
        { event: "search_performed", dimension: "results" },
        { event: "filter_applied", dimension: "process" },
      ]),
    )
  // A second facet, applied in the page: only the new filter is counted, not the search or the first filter again (a
  // full reload is a new visit, and counts afresh).
  const before = sent.length
  const filters = page.getByRole("form", { name: "Filters" })
  await filters.getByRole("switch", { name: "In-house only" }).click()
  await filters.getByRole("button", { name: "Apply filters" }).click()
  await expect(page).toHaveURL(/inHouse=1/)
  await expect.poll(() => sent.length).toBeGreaterThan(before)
  await page.waitForLoadState("networkidle")
  expect(sent.slice(before)).toEqual([{ event: "filter_applied", dimension: "in_house" }])
  // A card's website link: counted as a click on a card. The shop's own site is not opened (the suite allows no
  // request off this machine): the click's default is prevented after the link's own handler has run.
  await page.evaluate(() =>
    document.addEventListener(
      "click",
      (e) => {
        if ((e.target as Element).closest("a[target=_blank]")) e.preventDefault()
      },
      true,
    ),
  )
  await page
    .locator("[data-shop-card]")
    .first()
    .getByRole("link", { name: /^Website/ })
    .click()
  await expect.poll(() => sent).toContainEqual({ event: "external_shop_click", dimension: "card" })
  // A profile opened from the results: reached from a search.
  await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
  await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  await expect.poll(() => sent).toContainEqual({ event: "profile_opened", dimension: "search" })
  // Nothing but the two fields, ever: no place, no query, no slug.
  for (const body of sent)
    expect(Object.keys(body as object).sort()).toEqual(["dimension", "event"])
  expect(JSON.stringify(sent)).not.toMatch(/ghent|digital-print|demo-print-house/i)
})
