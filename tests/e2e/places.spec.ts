import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"

// Ticket 40 (FR-039, FR-042, FR-054; TEST-SEAMS S6): city pages. The canonical path is the English exonym, other names
// redirect with a 308; a place lists its own published shops; it is for search engines only with an approved intro and
// at least 3 shops; a place without shops is a 404. Ghent's intro is a draft until the owner approves it, so for now
// every place page is noindex and none is in the sitemap; tests/unit/place-intros.test.ts covers the approved case.
const SITE = "http://localhost:3100"

test("Ghent lists its own published shops under its draft intro, with honest structured data", async ({
  page,
}) => {
  await page.goto("/places/be/ghent")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Print shops in Ghent")
  // Where it is, which tells same-named places apart (geo-expansion ticket 03).
  await expect(page.getByText("Flemish Region, Belgium", { exact: true })).toBeVisible()
  await expect(page.getByText("Draft intro, not yet approved")).toBeVisible() // demo mode (D-035)
  const count = await page.locator("[data-shop-card]").count()
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    `${count} print shops listed in Ghent`,
  )
  const jsonLd = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  )
  expect(jsonLd).toMatchObject({ "@type": "CollectionPage", mainEntity: { numberOfItems: count } })
  await page.getByRole("link", { name: "See them on the map" }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent$/)
})

test("the place pages are accessible and fit at every width", async ({ page }) => {
  await page.goto("/places/be/ghent")
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("other names redirect with a 308; places without shops and unknown places are 404s", async ({
  request,
}, info) => {
  once(info)
  for (const name of ["gent", "gand", "Gent"]) {
    const response = await request.get(`/places/be/${name}`, { maxRedirects: 0 })
    expect(response.status(), name).toBe(308)
    expect(response.headers().location).toMatch(/\/places\/be\/ghent$/)
  }
  const kept = await request.get("/places/BE/ghent?utm_source=x", { maxRedirects: 0 })
  expect(kept.status()).toBe(308) // an upper-case country is another name of the path
  expect(kept.headers().location).toMatch(/\/places\/be\/ghent\?utm_source=x$/) // the query kept
  expect((await request.get("/places/nl/rotterdam")).status()).toBe(404) // in the gazetteer, no shop
  expect((await request.get("/places/be/nowhere")).status()).toBe(404)
  expect((await request.get("/places/nl/ghent")).status()).toBe(404) // the wrong country
})

test("a place is noindex and out of the sitemap without an approved intro and 3 shops", async ({
  request,
}, info) => {
  once(info)
  const robots = async (path: string) =>
    (await (await request.get(path)).text()).match(/<meta name="robots" content="([^"]+)"/)?.[1]
  expect(await robots("/places/be/ghent")).toContain("noindex") // 14 shops, the intro not yet approved
  expect(await robots("/places/be/liege")).toContain("noindex") // 1 shop, no intro
  const sitemap = await (await request.get("/sitemap.xml")).text()
  expect(sitemap).not.toContain(`${SITE}/places/`)
})

test("a profile's breadcrumb links to its place page", async ({ page }, info) => {
  once(info)
  await page.goto("/shops/demo-print-house-01")
  await page
    .getByRole("navigation", { name: /breadcrumb/i })
    .getByRole("link", { name: "Ghent" })
    .click()
  await expect(page).toHaveURL(/\/places\/be\/ghent$/)
})
