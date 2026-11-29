import type { APIRequestContext } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"

// Ticket 41 (FR-039, FR-037, FR-042; TEST-SEAMS S6): capability pages. An active process or finishing lists the
// published shops that list it, in the FR-011 order of a search without a place (the API's), under its definition; an
// inactive or unknown term, or a product, is a 404. Each card leads with the page's capability. Before the owner approves
// a definition (D-035) the page is noindex and out of the sitemap; tests/unit/list-pages.test.ts covers the rule, and
// tests/integration/list-pages.test.ts the counts. Since the owner approved the five active definitions (2026-11-29,
// D-084) no active term is a draft, so the demo's draft label has no e2e case; an approved one is indexed only with 3
// shops of known provision (digital has 3 in the demo, die cutting 1). No fixture term is active without shops, so the empty panel (the
// Explore one, EmptyPanel) has no e2e case.
const api = async (request: APIRequestContext, query: string) =>
  (await (await request.get(`/api/shops?${query}`)).json()) as {
    items: { name: string }[]
    total: number
  }

test("Digital lists the shops that list it, in the search's own order, under its approved definition", async ({
  page,
  request,
}, info) => {
  once(info)
  await page.goto("/capabilities/digital")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Digital print shops")
  await expect(page.getByText(/^Professional digital printing offered to clients/)).toBeVisible()
  await expect(page.getByText("Draft definition, not yet approved")).toHaveCount(0)
  const expected = await api(request, "process=digital&pageSize=50")
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    `${expected.total} shops listed with it`,
  )
  const names = await page.locator("[data-shop-card] h3").allTextContents()
  expect(names).toEqual(expected.items.map((i) => i.name)) // FR-011: no editorial boost, the search's order
  await page.getByRole("link", { name: "See them on the map" }).click()
  await expect(page).toHaveURL(/\/explore\?process=digital$/)
})

test("a card leads with the page's capability and how the shop does it, even when not confirmed", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/capabilities/die_cutting")
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("1 shop listed with it")
  await expect(page.getByText("Sorted by name, never by payment.")).toBeVisible()
  const first = page.locator("[data-shop-card] ul > li").first()
  await expect(first).toContainText("Die cutting")
  await expect(first).toContainText("Not confirmed")
})

test("a profile's process and finishing link to their capability pages", async ({ page }, info) => {
  once(info)
  await page.goto("/shops/demo-print-house-01")
  await page.getByRole("table").getByRole("link", { name: "Die cutting" }).click()
  await expect(page).toHaveURL(/\/capabilities\/die_cutting$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Die cutting print shops")
})

test("capability pages are accessible and fit at every width", async ({ page }) => {
  await page.goto("/capabilities/digital")
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("an inactive or unknown term, or a product, is a 404; an approved definition reaches the sitemap only with 3 shops", async ({
  request,
}, info) => {
  once(info)
  for (const slug of ["risograph", "no-such-term", "business_cards", "Digital"])
    expect((await request.get(`/capabilities/${slug}`)).status(), slug).toBe(404)
  const robots = (html: string) => html.match(/<meta name="robots" content="([^"]+)"/)?.[1] ?? ""
  const sitemap = await (await request.get("/sitemap.xml")).text()
  // Approved, and 3 shops with a known provision: in the metadata, the structured data and the sitemap. Until the
  // public-release gate the whole site stays noindex (lib/seo.ts SITE_ROBOTS), so the robots tag says noindex either way.
  const digital = await (await request.get("/capabilities/digital")).text()
  expect(robots(digital)).toContain("noindex")
  expect(digital).toContain('content="Professional digital printing')
  expect(digital).toContain('"DefinedTerm"')
  expect(sitemap).toContain("/capabilities/digital")
  // Approved, but 1 shop: noindex in its own right, and out of the sitemap.
  expect(robots(await (await request.get("/capabilities/die_cutting")).text())).toContain("noindex")
  expect(sitemap).not.toContain("/capabilities/die_cutting")
})
