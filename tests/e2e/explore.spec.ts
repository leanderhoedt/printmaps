import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  once,
  storedPointsIn,
} from "./helpers"

// Ticket 08 (FR-006, FR-008, FR-010, FR-013, FR-049; TEST-SEAMS S1, J4): the Explore list renders on the server, works
// without JavaScript, links each card to its profile and its website, and says what it skipped.
const cardNames = (page: import("@playwright/test").Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()

test.describe("without JavaScript (J4)", () => {
  test.use({ javaScriptEnabled: false })

  test(
    "/explore?place=ghent lists published shops by distance and the GET form submits",
    JOURNEY,
    async ({ page }) => {
      await page.goto("/explore?place=ghent")
      const names = await cardNames(page)
      expect(names[0]).toBe("Demo Print House 01")
      const at = (name: string) => names.indexOf(name)
      for (const [earlier, later] of [
        ["Demo Print House 01", "Demo Copy Shop 07"],
        ["Demo Copy Shop 07", "Demo Print Hub 09"],
        ["Demo Print Hub 09", "Demo Offset Works 03"],
        ["Demo Offset Works 03", "Demo Home Studio 14"],
        ["Demo Home Studio 14", "Demo Quick Print 10"],
      ])
        expect(at(earlier), `${earlier} before ${later}`).toBeLessThan(at(later))
      for (const hidden of [
        "Demo Suppressed 15",
        "Demo Archived 16",
        "Demo Draft 17",
        "Demo Merged 20",
      ])
        expect(names).not.toContain(hidden)
      // Ticket 89 (D-045): Ghent and its surroundings, not the whole country.
      await expect(page.getByRole("status").filter({ hasText: "within 15 km" })).toContainText(
        `${names.length} shops within 15 km of Ghent · demo data`,
      )
      // The form is a plain GET form: typing a name in another language reproduces the search as a link.
      await page.getByLabel("Shop name, city or postal code").fill("Gand")
      await page.getByRole("button", { name: "Search" }).click()
      await expect(page).toHaveURL(/\/explore\?q=Gand$/)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        /\/explore\?place=ghent$/,
      )
      expect((await cardNames(page))[0]).toBe("Demo Print House 01")
      await expect(page.getByLabel("Shop name, city or postal code")).toHaveValue("Ghent")
      // View profile goes to the canonical profile.
      await page.getByRole("link", { name: "View profile of Demo Print House 01" }).click()
      await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
    },
  )
})

test.describe("place-search scope without JavaScript (ticket 89, D-045)", () => {
  test.use({ javaScriptEnabled: false })

  test(
    "a city search lists that city and nearby, and widens step by step to everywhere",
    JOURNEY,
    async ({ page }) => {
      await page.goto("/explore?place=ghent")
      let names = await cardNames(page)
      expect(names).toContain("Demo Quick Print 10") // city-level, by its expected distance
      for (const far of ["Demo Brussels Print 13", "Demo Drukkerij 12", "Demo Imprimerie 11"])
        expect(names, far).not.toContain(far)
      const main = page.getByRole("main")
      await expect(main).toContainText(`${names.length} shops within 15 km of Ghent`)
      await expect(main).toContainText("3 more further away.")
      // 30 km reaches no one more here, so the link goes straight to the step that does, and says how many it adds.
      await main.getByRole("link", { name: "Include 2 more shops up to 60 km away" }).click()
      await expect(page).toHaveURL(/\/explore\?place=ghent&within=60$/)
      names = await cardNames(page)
      expect(names).toContain("Demo Brussels Print 13")
      expect(names).not.toContain("Demo Imprimerie 11")
      await expect(main).toContainText("1 more further away.")
      await main.getByRole("link", { name: "Show all 17 shops" }).click()
      await expect(page).toHaveURL(/\/explore\?place=ghent&within=all$/)
      names = await cardNames(page)
      expect(names).toContain("Demo Imprimerie 11")
      expect(names[0]).toBe("Demo Print House 01") // the same order, only more of it
      await expect(main).toContainText(`${names.length} shops listed`)
      await expect(main.getByRole("link", { name: /^Include \d|^Show all/ })).toHaveCount(0)
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        /\/explore\?place=ghent&within=all$/,
      )
    },
  )
})

test("no Explore payload carries a city-level listing's stored point (ticket 14, FR-014, ADR-0005)", async ({
  request,
}, info) => {
  once(info)
  // D10 and D14 are city-level: their cards show the place and the approximate distance only.
  for (const path of [
    "/explore",
    "/explore?place=ghent",
    "/explore?place=ghent&within=30",
    "/explore?place=ghent&within=60",
    "/explore?place=ghent&within=all",
    "/explore?place=brussels&within=all",
  ]) {
    const html = await (await request.get(path)).text()
    for (const name of ["Demo Quick Print 10", "Demo Home Studio 14"])
      expect(html, path).toContain(name)
    expect(storedPointsIn(html), path).toEqual([])
  }
})

test("an empty scope says so and offers to widen; accessible and without overflow", async ({
  page,
}) => {
  // Rotterdam is in the gazetteer and has no listed shop nearby.
  await page.goto("/explore?place=rotterdam")
  const main = page.getByRole("main")
  await expect(main.getByRole("status").filter({ hasText: "No shops within" })).toHaveText(
    "No shops within 15 km of Rotterdam yet.",
  )
  await expect(main).toContainText("17 more further away.")
  // Nothing within 30 or 60 km either, so the one step that adds shops is everywhere.
  await expect(main.getByRole("link", { name: "Show all 17 shops" })).toHaveAttribute(
    "href",
    "/explore?place=rotterdam&within=all",
  )
  // Ticket 90: beside the static plate, Rotterdam marked inside its frame.
  const plate = page.getByTestId("scope-plate")
  const mark = plate.locator('[data-mark="place"] circle').first()
  const [frame, dot] = [await plate.boundingBox(), await mark.boundingBox()]
  expect(dot!.x).toBeGreaterThanOrEqual(frame!.x)
  expect(dot!.y).toBeGreaterThanOrEqual(frame!.y)
  expect(dot!.x + dot!.width).toBeLessThanOrEqual(frame!.x + frame!.width)
  expect(dot!.y + dot!.height).toBeLessThanOrEqual(frame!.y + frame!.height)
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "cards: profile and website actions, evidence labels, the city-level line, accessible",
  JOURNEY,
  async ({ page }) => {
    await page.goto("/explore?place=ghent")
    const card = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: "Demo Print House 01" }) })
    await expect(
      card.getByRole("link", { name: "View profile of Demo Print House 01" }),
    ).toHaveAttribute("href", "/shops/demo-print-house-01")
    const website = card.getByRole("link", {
      name: "Website of Demo Print House 01 (opens in a new tab)",
    })
    await expect(website).toHaveAttribute("target", "_blank")
    await expect(website).toHaveAttribute("rel", "noopener noreferrer")
    await expect(card).toContainText("Editor checked · 03 Sep 2026")
    await expect(card).not.toContainText(/verified/i)
    const cityLevel = page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: "Demo Quick Print 10" }) })
    await expect(cityLevel).toContainText("Shown at city level. The exact address isn't public.")
    await expect(cityLevel).toContainText(/≈ 4\.7 km · approximate \(city-level location\)/)
    await expect(page.getByRole("main")).toContainText(
      "Sorted by relevance, then distance from Ghent centre and name",
    )
    await expectAccessible(page)
    await expectNoOverflow(page)
  },
)

test("keyboard: search, then the first card's profile", async ({ page }, info) => {
  test.skip(isPhone(info), "the keyboard path is checked on wide screens")
  await page.goto("/explore")
  await page.getByLabel("Shop name, city or postal code").focus()
  await page.keyboard.type("9000")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/q=9000/)
  const first = page.getByRole("link", { name: /^View profile of / }).first()
  await first.focus()
  await expect(first).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/shops\/demo-print-house-01$/)
})

test("a link with unknown or malformed parameters says what it skipped and still searches", async ({
  page,
}) => {
  await page.goto("/explore?place=ghent&process=%3Cscript%3E&inHouse=maybe")
  await expect(page.getByRole("main")).toContainText(
    "Some filters in this link weren't recognised and were skipped.",
  )
  expect((await cardNames(page))[0]).toBe("Demo Print House 01")
})

test("an unknown place is named and the list falls back to every shop by name; an ambiguous one suggests places", async ({
  page,
}) => {
  await page.goto("/explore?place=Atlantis")
  await expect(page.getByRole("main")).toContainText("We couldn't find “Atlantis”.")
  await expect(page.getByRole("main")).toContainText("Sorted by name, never by payment.")
  const names = await cardNames(page)
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")))
  await page.goto("/explore?place=Bru")
  // Each suggestion says where it is (geo-expansion ticket 03).
  const suggestion = page.getByRole("link", {
    name: "Brussels, Brussels-Capital Region, Belgium",
    exact: true,
  })
  await expect(suggestion).toHaveAttribute("href", "/explore?place=brussels")
  await expectAccessible(page)
})

// Ticket 12 (FR-006, FR-011; TEST-SEAMS S1): one box for places and shop names. A name or alias finds the shop, accents
// folded; text that could also be a place offers the places; no match offers to clear the search and to add a shop.
test("search a shop name through its alias, then open its profile", JOURNEY, async ({ page }) => {
  await page.goto("/explore")
  await page.getByLabel("Shop name, city or postal code").fill("Démo Imprimerie")
  await page.getByRole("button", { name: "Search" }).click()
  await expect(page).toHaveURL(/\/explore\?q=D%C3%A9mo\+Imprimerie$/)
  await expect(page.getByRole("status").filter({ hasText: "match" })).toContainText(
    "“Démo Imprimerie”",
  )
  expect((await cardNames(page))[0]).toBe("Demo Imprimerie 11")
  await expect(page.getByRole("main")).toContainText("Sorted by how closely the name matches")
  await expect(page.getByLabel("Shop name, city or postal code")).toHaveValue("Démo Imprimerie")
  await expectAccessible(page)
  await page.getByRole("link", { name: "View profile of Demo Imprimerie 11" }).click()
  await expect(page).toHaveURL(/\/shops\/demo-imprimerie-11$/)
})

test("text that could be a place offers it; text that matches nothing offers to clear it", async ({
  page,
}) => {
  await page.goto("/explore?q=Bru")
  await expect(page.getByRole("main")).toContainText("Looking for a place? Did you mean")
  await expect(
    page.getByRole("link", { name: "Brussels, Brussels-Capital Region, Belgium", exact: true }),
  ).toHaveAttribute("href", "/explore?place=brussels")
  expect(await cardNames(page)).toContain("Demo Brussels Print 13") // "Bru" starts one of its words
  await page.goto("/explore?q=Zzyzx%20Qwrt")
  await expect(page.getByRole("main")).toContainText("No perfect match.")
  await expect(page.getByRole("link", { name: "Clear search" })).toHaveAttribute("href", "/explore")
  await expect(page.getByRole("main").getByRole("link", { name: "Add a shop" })).toBeVisible()
  await expectAccessible(page)
  await page.goto("/explore?q=%25%25%25")
  await expect(page.getByRole("main")).toContainText("weren't recognised")
})

test("campaign identifiers are ignored silently; the 404 page offers search and Explore", async ({
  page,
}) => {
  await page.goto("/explore?place=ghent&utm_source=reddit&fbclid=abc")
  await expect(page.getByRole("main")).not.toContainText("weren't recognised")
  await page.goto("/shops/no-such-shop")
  await expect(page.getByRole("main")).toContainText(
    "You can search the atlas or start from Explore.",
  )
  await expect(page.getByRole("main").getByRole("search")).toBeVisible()
  await expect(
    page.getByRole("main").getByRole("link", { name: "Start from Explore" }),
  ).toHaveAttribute("href", "/explore")
})

test("the header links to Explore", async ({ page }, info) => {
  test.skip(isPhone(info), "the phone menu is covered in chrome.spec.ts")
  await page.goto("/")
  await expect(page.getByRole("banner").getByRole("link", { name: "Explore" })).toHaveAttribute(
    "href",
    "/explore",
  )
})
