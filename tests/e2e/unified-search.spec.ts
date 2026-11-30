import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, once, oncePerEngine } from "./helpers"

// Ticket 19 (FR-006 AM-16, FR-037, TEST-SEAMS S1): one box reads a place, specialties and a shop name. Specialties
// become the same removable filters the filter form sets, the results are exactly that filtered search, and the words
// can always be searched as a shop name instead. The fixtures' active specialty is Digital (D-035); NL and FR aliases
// wait for review (Q6), so the place is typed in Dutch here and the specialty in English.
const box = (page: Page) => page.getByRole("combobox", { name: "Shop name, city or postal code" })
const cards = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
const search = async (page: Page, text: string) => {
  await box(page).fill(text)
  await box(page).press("Enter")
  await page.waitForURL((url) => url.searchParams.get("q") === text)
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test(
    "a place and a specialty become the place search with a removable filter",
    JOURNEY,
    async ({ page }, info) => {
      oncePerEngine(info)
      await page.goto("/explore?place=ghent&process=digital")
      const filtered = await cards(page)
      expect(filtered.length).toBeGreaterThan(0)
      await page.goto("/explore")
      await search(page, "Gent digital")
      expect(await cards(page)).toEqual(filtered)
      const pills = page.getByRole("list", { name: "Applied filters" })
      await expect(pills).toContainText("Digital")
      await expect(page.getByRole("main")).toContainText(
        "Your search was read as a place and specialties",
      )
      // Removing the filter keeps the place.
      await pills.getByRole("link", { name: "Remove Digital filter" }).click()
      await expect(page).toHaveURL(/\/explore\?place=ghent$/)
    },
  )
})

test("the same words can be searched as a shop name; a name is never read as a specialty", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore")
  await search(page, "Gent digital")
  await page.getByRole("link", { name: "Search shop names for “Gent digital”" }).click()
  await expect(page).toHaveURL(/\/explore\?q=Gent\+digital&match=name$/)
  await expect(page.getByRole("list", { name: "Applied filters" })).toHaveCount(0)
  // "Demo Riso" names a shop, not a specialty: a name search, no filter.
  await search(page, "Demo Riso")
  expect((await cards(page))[0]).toBe("Demo Riso Studio 02")
  await expect(page.getByRole("list", { name: "Applied filters" })).toHaveCount(0)
})

test("the API reads the box's text the same way (S1)", async ({ page, request }, info) => {
  once(info)
  const ids = async (query: string) =>
    (
      (await (await request.get(`/api/shops?${query}`)).json()) as { items: { id: string }[] }
    ).items.map((i) => i.id)
  expect(await ids(`q=${encodeURIComponent("Gent digital")}`)).toEqual(
    await ids("place=ghent&process=digital"),
  )
  expect(await ids(`q=${encodeURIComponent("Gent digital")}&match=name`)).toEqual([])
  await page.goto("/explore") // keeps the fixture's page open for the shared afterEach
})

// D-060 (approved 2026-11-10): the chips sit below the box. The box keeps its name and role, the notice says what was
// read, each chip is removable from the keyboard, and nothing overflows or overlaps at any width.
test("the read search is accessible and fits at every width", async ({ page }) => {
  await page.goto("/explore")
  await search(page, "Gent digital")
  const pills = page.getByRole("list", { name: "Applied filters" })
  await expect(pills).toBeVisible()
  await expect(box(page)).toBeVisible()
  await expect(page.getByRole("main")).toContainText(
    "Your search was read as a place and specialties",
  )
  await expectAccessible(page)
  await expectNoOverflow(page)
  const field = await box(page).boundingBox()
  const chips = await pills.boundingBox()
  expect(chips!.y).toBeGreaterThanOrEqual(field!.y + field!.height) // below the box, never over it
  await pills.getByRole("link", { name: "Remove Digital filter" }).focus()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/explore\?place=ghent$/)
})

// The combobox (COMPONENT-STATES §2): suggestions from the server, chosen with the keyboard.
const choose = async (page: Page, name: RegExp) => {
  for (let step = 0; step < 8; step++) {
    await box(page).press("ArrowDown")
    if (await page.getByRole("option", { name, selected: true }).count()) return
  }
  throw new Error(`no suggestion ${name}`)
}

test(
  "suggestions: arrows choose, Enter opens, Esc closes; Enter alone submits the text",
  JOURNEY,
  async ({ page }, info) => {
    oncePerEngine(info)
    await page.goto("/explore")
    await box(page).fill("Gen")
    await expect(
      page.getByRole("option", { name: /^Ghent, Flemish Region, Belgium\s*Place$/ }),
    ).toBeVisible()
    await expect(box(page)).toHaveAttribute("aria-expanded", "true")
    await box(page).press("Escape")
    await expect(page.getByRole("listbox")).toBeHidden()
    await choose(page, /^Ghent/)
    await box(page).press("Enter")
    await expect(page).toHaveURL(/\/explore\?place=ghent$/)
    await expect(page.getByText(/shops? within \d+ km of Ghent/).first()).toBeVisible()
    // A shop opens its profile.
    await box(page).fill("Demo Riso")
    await expect(page.getByRole("option", { name: /^Demo Riso Studio 02/ })).toBeVisible()
    await choose(page, /^Demo Riso Studio 02/)
    await box(page).press("Enter")
    await expect(page).toHaveURL(/\/shops\/demo-riso-studio-02$/)
    // Enter without a chosen suggestion searches the text as typed; so does the Search button, whatever was chosen.
    await page.goto("/explore")
    await box(page).fill("Demo Riso")
    await expect(page.getByRole("option").first()).toBeVisible()
    await box(page).press("Enter")
    await expect(page).toHaveURL(/\/explore\?q=Demo\+Riso$/)
    // The search's page has rendered (its box is a new one, so typing earlier would go to the old box): its count
    // names the text.
    await expect(page.getByText(/shops? matche?s? “Demo Riso”/).first()).toBeVisible()
    // The new box already holds the text: typing the same text changes nothing, so the list would open only if a focus
    // event happened to. Clear it, then type.
    await box(page).fill("")
    await box(page).fill("Demo Riso")
    await expect(page.getByRole("option", { name: /^Demo Riso Studio 02/ })).toBeVisible()
    await choose(page, /^Demo Riso Studio 02/)
    await page.getByRole("button", { name: "Search" }).focus()
    await expect(page.getByRole("listbox")).toBeHidden()
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/explore\?q=Demo\+Riso$/)
    await expect(page.getByRole("button", { name: "Search" })).not.toHaveAttribute("aria-busy")
  },
)

test("the open suggestion list is accessible and fits at every width", async ({ page }) => {
  await page.goto("/explore")
  await box(page).fill("Gen")
  await expect(page.getByRole("option", { name: /^Ghent/ })).toBeVisible()
  await expectAccessible(page)
  await expectNoOverflow(page)
})

// Geo-expansion ticket 03 (ADR-0012 §6): the box asks for suggestions with the page's map view and searched place, so the
// server reads a bare postal code in the search's country.
test("the box sends the page's view and place with its text", async ({ page }) => {
  const view = "4.2,50.7,4.5,50.9"
  await page.goto(`/explore?bbox=${view}`)
  const sent = page.waitForRequest((r) => r.url().includes("/api/search/suggest"))
  await box(page).fill("1000")
  expect(new URL((await sent).url()).searchParams.get("bbox")).toBe(view)
  await expect(
    page.getByRole("option", { name: /^Brussels, Brussels-Capital Region, Belgium\s*Place$/ }),
  ).toBeVisible()
  await page.goto("/explore?place=ghent")
  const nearGhent = page.waitForRequest((r) => r.url().includes("/api/search/suggest"))
  await box(page).fill("1000")
  expect(new URL((await nearGhent).url()).searchParams.get("place")).toBe("ghent")
})
