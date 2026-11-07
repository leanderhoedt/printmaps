import pg from "pg"

import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 44 (FR-033, J7; TEST-SEAMS S9, scenario 12): a visitor's searches, profile opens and website clicks are
// counted as daily aggregates through a same-origin beacon, with no cookie and no request to any other origin. Other
// suites count too, so each check reads an increase.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 1 })
test.afterAll(() => admin.end())
const count = async (event: string, dimension: string) =>
  (
    await admin.query<{ n: number }>(
      `select coalesce(sum(count), 0)::int as n from public.activity_counts
       where day = (now() at time zone 'utc')::date and event = $1 and dimension = $2`,
      [event, dimension],
    )
  ).rows[0]!.n

test("J7: public pages set no cookie and ask no other origin, and the beacon counts a search, a profile from it and a website click", async ({
  page,
}, info) => {
  once(info)
  const origins = new Set<string>()
  page.on("request", (request) => origins.add(new URL(request.url()).origin))
  const before = {
    search: await count("search_performed", "results"),
    filter: await count("filter_applied", "process"),
    profile: await count("profile_opened", "search"),
    click: await count("external_shop_click", "card"),
  }
  await page.goto("/")
  await page.goto("/about")
  await page.goto("/explore?place=ghent&process=digital")
  await expect(page.locator("[data-shop-card]").first()).toBeVisible()
  await expect.poll(() => count("search_performed", "results")).toBeGreaterThan(before.search)
  await expect.poll(() => count("filter_applied", "process")).toBeGreaterThan(before.filter)
  // A result card's website link: counted as a click from a card. The shop's own site is not opened (the suite allows
  // no request off this machine): the click's default is prevented after the link's own handler has run.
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
  await expect.poll(() => count("external_shop_click", "card")).toBeGreaterThan(before.click)
  // A profile opened from the results: counted as reached from a search.
  await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
  await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
  await expect.poll(() => count("profile_opened", "search")).toBeGreaterThan(before.profile)
  // No cookie, and every request went to the site itself.
  expect(await page.context().cookies()).toEqual([])
  expect([...origins].filter((o) => o !== new URL(page.url()).origin)).toEqual([])
})
