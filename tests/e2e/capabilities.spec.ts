import type { APIRequestContext } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"

// Ticket 41 (FR-039, FR-037, FR-042; TEST-SEAMS S6): capability pages. An active process or finishing lists the
// published shops that list it, in the FR-011 order of a search without a place (the API's), under its definition; an
// inactive or unknown term, or a product, is a 404. Before the owner approves a definition (D-035) the page is noindex
// and out of the sitemap; tests/unit/list-pages.test.ts covers the rule.
const api = async (request: APIRequestContext, query: string) =>
  (await (await request.get(`/api/shops?${query}`)).json()) as {
    items: { name: string }[]
    total: number
  }

test("Digital lists the shops that list it, in the search's own order, under its draft definition", async ({
  page,
  request,
}, info) => {
  once(info)
  await page.goto("/capabilities/digital")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Digital print shops")
  await expect(page.getByText("Draft definition, not yet approved")).toBeVisible() // demo mode (D-035)
  const expected = await api(request, "process=digital&pageSize=50")
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    `${expected.total} shops list it`,
  )
  const names = await page.locator("[data-shop-card] h3").allTextContents()
  expect(names).toEqual(expected.items.map((i) => i.name)) // FR-011: no editorial boost, the search's order
  await page.getByRole("link", { name: "See them on the map" }).click()
  await expect(page).toHaveURL(/\/explore\?process=digital$/)
})

test("capability pages are accessible and fit at every width", async ({ page }) => {
  await page.goto("/capabilities/digital")
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("an inactive or unknown term, or a product, is a 404; a draft definition is noindex and not in the sitemap", async ({
  request,
}, info) => {
  once(info)
  for (const slug of ["risograph", "no-such-term", "business_cards", "Digital"])
    expect((await request.get(`/capabilities/${slug}`)).status(), slug).toBe(404)
  const html = await (await request.get("/capabilities/digital")).text()
  expect(html.match(/<meta name="robots" content="([^"]+)"/)?.[1]).toContain("noindex")
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/capabilities/")
})
