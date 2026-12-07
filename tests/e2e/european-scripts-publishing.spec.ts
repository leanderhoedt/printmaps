import type { Page } from "@playwright/test"
import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"

// Geo-expansion ticket 07 (ADR-0012 §9): shop names beyond Latin-1 are found with or without their accents, read in the
// brand faces where those have the letters, and have readable ASCII addresses. Labelled demo shops in Ghent, made and
// deleted here; they add published listings, so this runs in the `publishing` project, at 1440 and then at 390.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
const GHENT = "a0000000-0000-4000-8000-000000000001"
// The slug is slug_base's, as an approval or an import makes it.
const SHOPS = [
  { name: "Drukarnia Łódź", slug: "drukarnia-lodz", search: "lodz" },
  { name: "Tipografia Brașov", slug: "tipografia-brasov", search: "brasov" },
  {
    name: "Τυπογραφείο Θεσσαλονίκης",
    slug: "typografeio-thessalonikis",
    search: "τυπογραφειο",
  },
  { name: "Печатница Пловдив", slug: "pechatnitsa-plovdiv", search: "пловдив" },
]

const cleanup = () =>
  admin.query("delete from public.shops where slug = any($1::text[])", [SHOPS.map((s) => s.slug)])

test.beforeAll(async () => {
  await cleanup()
  for (const shop of SHOPS)
    await admin.query(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values (public.slug_base($1), $1, $2, 'city', 'published', true)`,
      [shop.name, GHENT],
    )
})
test.afterAll(async () => {
  await cleanup()
  await admin.end()
})

/** The faces the browser drew an element's text with (Chrome's own report). */
async function facesOf(page: Page, selector: string) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("DOM.enable")
  await cdp.send("CSS.enable")
  const { root } = await cdp.send("DOM.getDocument")
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector })
  const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId })
  await cdp.detach()
  return fonts.map((f) => ({ family: f.familyName, web: f.isCustomFont }))
}

for (const [width, height] of [
  [1440, 900],
  [390, 844],
] as const)
  test(`the four names are found, read and linked at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    for (const shop of SHOPS) {
      await page.goto(`/explore?q=${encodeURIComponent(shop.search)}`)
      const card = page.locator("[data-shop-card]", { hasText: shop.name })
      await expect(card, shop.search).toBeVisible()
      await expectNoOverflow(page)
      await card
        .getByRole("link", { name: new RegExp(shop.name) })
        .first()
        .click()
      await expect(page).toHaveURL(new RegExp(`/shops/${shop.slug}$`))
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(shop.name)
      await page.evaluate(() => document.fonts.ready)
      await expectNoOverflow(page)
    }

    // Headings: extended Latin from Space Grotesk; Greek and Cyrillic, which it lacks, from the fallback, IBM Plex Sans;
    // nothing from a system font.
    for (const shop of SHOPS) {
      await page.goto(`/shops/${shop.slug}`)
      await page.evaluate(() => document.fonts.ready)
      const faces = await facesOf(page, "h1")
      const latin = /^[\p{Script=Latin}\s]+$/u.test(shop.name)
      expect(
        faces.map((f) => (f.family.match(/Space Grotesk|IBM Plex Sans/) ?? [f.family])[0]),
        shop.name,
      ).toContain(latin ? "Space Grotesk" : "IBM Plex Sans")
      for (const face of faces) expect(face.web, `${shop.name}: ${face.family}`).toBe(true)
    }
    // Greek and Cyrillic in the text face: IBM Plex Sans's own subsets load.
    for (const [slug, first] of [
      ["typografeio-thessalonikis", "U+384"],
      ["pechatnitsa-plovdiv", "U+400"],
    ] as const) {
      await page.goto(`/shops/${slug}`)
      await expect
        .poll(
          () =>
            page.evaluate(
              (start) =>
                [...document.fonts].some(
                  (f) =>
                    f.family.includes("ibmPlexSans") &&
                    f.unicodeRange.toUpperCase().startsWith(start) &&
                    f.status === "loaded",
                ),
              first,
            ),
          { message: slug },
        )
        .toBe(true)
      await expectAccessible(page)
    }
  })

test("their link previews draw", async ({ request }) => {
  for (const shop of SHOPS) {
    const preview = await request.get(`/shops/${shop.slug}/opengraph-image`)
    expect(preview.status(), shop.name).toBe(200)
    expect(preview.headers()["content-type"]).toBe("image/png")
  }
})
