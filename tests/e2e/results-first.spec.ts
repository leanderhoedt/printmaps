import { expect, test } from "./fixtures"
import { isPhone } from "./helpers"

// Ticket 90 (FR-005; D-025: a compact search bar with the results at the top): once a search is active, Explore leads
// with the results on desktop and tablet; phones keep the map-first shell (D-026, ticket 28). An empty scope keeps its
// geography: the static plate with the searched place marked, beside the panel (explore.spec.ts, the empty scope).
// The bare class, not the phone-only `max-md:sr-only` every width carries.
const SR_ONLY = /(?:^|\s)sr-only(?:\s|$)/
const LEDE = "Search a shop name, a city, a municipality or a Belgian postal code."
const firstCard = (page: import("@playwright/test").Page) =>
  page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3 }) })
    .first()

for (const [what, link] of [
  ["a place", "/explore?place=ghent"],
  ["a text", "/explore?q=Demo"],
  ["a filter", "/explore?process=digital"],
] as const)
  test(`after ${what} search the first card starts above the fold (1280 and 1440)`, async ({
    page,
  }, info) => {
    const width = info.project.use.viewport?.width ?? 0
    test.skip(width < 1280, "measured at 1280 and 1440 (ticket 90)")
    await page.goto(link)
    const top = (await firstCard(page).boundingBox())!.y
    expect(top, `${link} at ${width}`).toBeLessThan(page.viewportSize()!.height)
    await expect(firstCard(page).getByRole("heading", { level: 3 })).toBeInViewport({ ratio: 1 })
    // The sort note stays in the results header, above the cards (COPY §5: never by payment).
    const note = page.getByText(/^Sorted by .*never by payment\./).filter({ visible: true })
    expect((await note.boundingBox())!.y).toBeLessThan(top)
    // The introduction gave way to the search bar; the page keeps its heading for screen readers.
    await expect(page.getByText(LEDE)).toBeHidden()
    await expect(page.getByRole("heading", { level: 1 })).toHaveClass(SR_ONLY)
    await expect(
      page.getByRole("combobox", { name: "Shop name, city or postal code" }),
    ).toBeVisible()
  })

test("without a search the introduction stays (desktop and tablet)", async ({ page }, info) => {
  test.skip(isPhone(info), "phones open on the map (D-026)")
  await page.goto("/explore")
  await expect(page.getByText(LEDE)).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveClass(SR_ONLY)
  // Following the map alone is not a search: the introduction stays, so the map does not move under the pointer.
  await page.goto("/explore?bbox=3.6,51,3.8,51.1")
  await expect(page.getByText(LEDE)).toBeVisible()
})

test("phones keep the map first after a search (D-026)", async ({ page }, info) => {
  test.skip(!isPhone(info), "the phone shell")
  await page.goto("/explore?place=ghent")
  const map = page.getByRole("region", { name: "Map of these results" })
  await expect(map).toBeInViewport()
  // The map fills the screen behind the sheet, from the top, before any card.
  expect((await map.boundingBox())!.y).toBeLessThan((await firstCard(page).boundingBox())!.y)
})
