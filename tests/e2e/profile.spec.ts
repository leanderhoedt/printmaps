import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, storedPointsIn } from "./helpers"

// Ticket 09 (FR-014, FR-015, FR-029, FR-042; spec §6; COMPONENT-STATES §4; COPY §6, §7): the complete public profile.
// PROFILE09_EVIDENCE=1 also writes screenshots to docs/review/evidence/09-shop-profile/ (docs/06 evidence).
const D01 = "/shops/demo-print-house-01"
const D03 = "/shops/demo-offset-works-03"
const D10 = "/shops/demo-quick-print-10"
const D14 = "/shops/demo-home-studio-14"

const jsonLd = async (page: import("@playwright/test").Page) =>
  JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as Record<
    string,
    unknown
  >

test(
  "two separate signals: an approved owner claim and the editor's review count",
  JOURNEY,
  async ({ page }) => {
    await page.goto(D01)
    const claimed = page.getByRole("region", { name: "Owner claimed" })
    await expect(claimed).toContainText("since 14 Aug 2026")
    await expect(claimed).toContainText("Not a seal of quality or capability.")
    const reviewed = page.getByRole("region", { name: "Capabilities reviewed: 1 of 5" })
    await expect(reviewed).toContainText("latest editor check · 03 Sep 2026")
    // A fact count, never a badge, a percentage or stars, and never merged with the claim.
    for (const signal of [claimed, reviewed])
      await expect(signal).not.toContainText(/%|★|verified/i)
    await expect(claimed).not.toContainText("reviewed")
  },
)

test("an unclaimed shop shows no claim, and a review count of zero without inventing a date", async ({
  page,
}) => {
  await page.goto(D03)
  await expect(page.getByRole("region", { name: "Owner claimed" })).toHaveCount(0)
  const reviewed = page.getByRole("region", { name: /^Capabilities reviewed: 0 of \d+$/ })
  await expect(reviewed).toContainText("no editor check yet")
  // Contact details only where the shop allows them (fixtures: D01 both, D03 none).
  const contact = page.getByRole("region", { name: "Contact" })
  await expect(contact).toContainText("Not public")
  expect(await jsonLd(page)).not.toHaveProperty("telephone")
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("contact details appear only with a recorded permission, and link straight to the shop", async ({
  page,
}) => {
  await page.goto(D01)
  const contact = page.getByRole("region", { name: "Contact" })
  await expect(
    contact.getByRole("link", { name: "hello@demo-print-house-01.example" }),
  ).toHaveAttribute("href", "mailto:hello@demo-print-house-01.example")
  // The fixture's number is in no allocated range (never a real one): shown as stored, without a link (ticket 06).
  await expect(contact).toContainText("+32 000 00 00 01")
  await expect(contact.getByRole("link", { name: "+32 000 00 00 01" })).toHaveCount(0)
  await expect(contact).not.toContainText("Not public")
  // D07 has an address on file but no recorded permission: it stays private.
  await page.goto("/shops/demo-copy-shop-07")
  await expect(page.getByRole("region", { name: "Contact" })).not.toContainText(
    "orders@demo-copy-shop-07.example",
  )
})

test(
  "city-level listings say so and have no coordinates in the HTML or the JSON-LD",
  JOURNEY,
  async ({ page, request }) => {
    // The stored points of D10 and D14 (db/seed.sql) never reach a public payload (FR-014, ADR-0005).
    for (const path of [D14, D10])
      expect(storedPointsIn(await (await request.get(path)).text()), path).toEqual([])
    await page.goto(D10)
    await expect(page.getByRole("main")).toContainText(
      "Shown at city level. The exact address isn't public.",
    )
    const data = await jsonLd(page)
    expect(data).not.toHaveProperty("geo")
    expect(data).toMatchObject({
      "@type": "LocalBusiness",
      name: "Demo Quick Print 10",
      address: { addressLocality: "Ghent", postalCode: "9000", addressCountry: "BE" },
    })
    await expectAccessible(page)
  },
)

test(
  "an evidence label explains itself in §6 words from a focusable button, on tap too, and Esc closes it",
  JOURNEY,
  async ({ page }) => {
    await page.goto(D01)
    const button = page.getByRole("button", {
      name: "About the Editor checked label for Offset (sheetfed)",
    })
    await button.click() // a tap on phones
    const note = page.getByRole("dialog", {
      name: "About the Editor checked label for Offset (sheetfed)",
    })
    await expect(note).toHaveText(
      "An editor reviewed documented evidence for this capability on 03 Sep 2026. Not a quality guarantee.",
    )
    await page.keyboard.press("Escape")
    await expect(note).toHaveCount(0)
    await expect(button).toBeFocused()
    await page
      .getByRole("button", { name: "About the Imported label for Die cutting" })
      .press("Enter")
    await expect(page.getByRole("dialog")).toHaveText(
      "Recorded by a data source. Not checked by us.",
    )
  },
)

test("masthead, breadcrumb, legend, canonical link and honest JSON-LD", async ({ page }, info) => {
  await page.goto(D01)
  await expect(page.getByRole("main")).toContainText("No. 001 · Ghent · Demo fixture")
  const crumbs = page.getByRole("navigation", { name: "Breadcrumb" })
  await expect(crumbs.getByRole("link", { name: "Ghent" })).toHaveAttribute(
    "href",
    "/places/be/ghent", // its place page (ticket 40)
  )
  await expect(page.getByRole("main")).toContainText(
    "In-house - Production happens at this shop, as reported.", // the owner's separator (3b9418be)
  )
  const sources = page.getByRole("region", { name: "Sources & freshness" })
  await expect(sources.getByRole("listitem")).toHaveText([
    "12 Oct 2026Owner reported Digital, Foil, Binding.",
    "03 Sep 2026Editor checked Offset (sheetfed).",
    "14 Aug 2026Claim approved An editor approved the owner's claim.",
    "01 Aug 2026Imported from Demo fixtures Die cutting.",
  ])
  await expect(sources).toContainText("Last checked 03 Sep 2026 · last owner update 12 Oct 2026.")
  // Canonical and Open Graph URLs use the configured origin (NEXT_PUBLIC_SITE_URL), never a fallback.
  const page01 = new URL("/shops/demo-print-house-01", process.env.NEXT_PUBLIC_SITE_URL).href
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", page01)
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", page01)
  await expect(page.getByRole("region", { name: "Capabilities reviewed: 1 of 5" })).toContainText(
    "Offset (sheetfed) checked against documented evidence.",
  )
  await expect(page.getByRole("main").getByRole("complementary")).toContainText(
    "This profile is managed by its owner.",
  )
  const data = await jsonLd(page)
  expect(data).toMatchObject({
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: "Demo Print House 01",
    url: "https://demo-print-house-01.example/",
    email: "hello@demo-print-house-01.example",
  })
  for (const key of ["geo", "aggregateRating", "review", "openingHours"])
    expect(data).not.toHaveProperty(key)
  if (process.env.PROFILE09_EVIDENCE === "1")
    await page.screenshot({
      path: `docs/review/evidence/09-shop-profile/profile-${info.project.name}.png`,
      fullPage: true,
    })
})

// Ticket 21 (FR-014, ADR-0005, D-028): the profile's mini-map shows a listing only as precisely as allowed.
const plate = (page: import("@playwright/test").Page) =>
  page.getByRole("figure").filter({ has: page.locator(".atlas-map") })

test(
  "the mini-map: D01's pin at its point, D10's dashed marker at the Ghent reference point (no pin)",
  JOURNEY,
  async ({ page }) => {
    await page.goto(D01)
    await expect(plate(page).locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
      timeout: 15_000,
    })
    const pin = plate(page).locator(".map-marker")
    await expect(pin).toHaveCount(1)
    await expect(pin).toBeVisible()
    await expect(plate(page).locator(".maplibregl-ctrl-attrib")).toBeVisible() // the credit
    await expect(pin).not.toHaveClass(/marker-approx/)
    expect(Number(await pin.getAttribute("data-lng"))).toBeCloseTo(3.731, 5)
    expect(Number(await pin.getAttribute("data-lat"))).toBeCloseTo(51.0555, 5)
    await expect(plate(page)).toContainText("Ghent")
    await expectAccessible(page)
    await expectNoOverflow(page)

    await page.goto(D10)
    await expect(plate(page).locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
      timeout: 15_000,
    })
    const approx = plate(page).locator(".map-marker")
    await expect(approx).toHaveCount(1)
    await expect(approx).toBeVisible() // a quarter of Ghent in view at least (ADR-0005 §5)
    await expect(approx).toHaveClass(/marker-approx/)
    // The town's public reference point (db/seed.sql places), never the listing's stored point.
    expect(Number(await approx.getAttribute("data-lng"))).toBeCloseTo(3.725, 5)
    expect(Number(await approx.getAttribute("data-lat"))).toBeCloseTo(51.054, 5)
    await expect(plate(page)).toContainText("Shown at city level. The exact address isn't public.")
    expect(storedPointsIn(await page.content())).toEqual([])
    await expectAccessible(page)
  },
)

test("when the map cannot load, the profile stays whole: the plate, its caption and every section", async ({
  page,
}, info) => {
  test.skip(!["1440x900-light", "390x844-light"].includes(info.project.name), "two sizes")
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    const response = await route.fetch()
    const body = await response.text()
    if (body.includes("maplibregl-marker")) return route.abort() // the chunk that carries MapLibre
    return route.fulfill({ response, body })
  })
  await page.goto(D01)
  await expect(plate(page)).toContainText("Map unavailable right now.")
  await expect(plate(page).locator(".atlas-map")).toHaveAttribute("data-state", "failed")
  await expect(page.getByRole("region", { name: "Contact" })).toBeVisible()
  await expect(page.getByRole("link", { name: /Visit website/ })).toBeVisible()
  await expect(plate(page).locator("svg").first()).toBeVisible() // the static plate stays
  expect(errors).toEqual([])
  await page.unrouteAll({ behavior: "ignoreErrors" })
})

test("the mini-map is a locator: nothing on it pans, zooms or selects; at phone widths too, the marker stays", async ({
  page,
}, info) => {
  test.skip(!["390x844-light", "1440x900-light"].includes(info.project.name), "two sizes")
  await page.goto(D10)
  await expect(plate(page).locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
  await expect(plate(page).getByRole("button", { name: "Zoom in" })).toHaveCount(0)
  const before = page.url()
  const box = (await plate(page).locator(".maplibregl-canvas").boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.wheel(0, -600) // over an inert map, the page takes the wheel
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  expect(page.url()).toBe(before) // no ?select=
  // Rotated, as a phone turns: the dashed marker is still shown.
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(plate(page).locator(".map-marker")).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(plate(page).locator(".map-marker")).toBeVisible()
})
