import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone } from "./helpers"

// Ticket 90 (FR-005; D-025: a compact search bar with the results at the top): once a search is active, Explore leads
// with the results on desktop and tablet; phones keep the map-first shell (D-026, ticket 28). An empty scope keeps its
// geography: the static plate with the searched place marked, beside the panel.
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
    test.skip(
      width < 1280 || info.project.name.startsWith("firefox"),
      "measured at 1280 and 1440 (ticket 90)",
    )
    await page.goto(link)
    const top = (await firstCard(page).boundingBox())!.y
    expect(top, `${link} at ${width}`).toBeLessThan(page.viewportSize()!.height)
    // The introduction gave way to the search bar; the page keeps its heading for screen readers.
    await expect(page.getByText("Find a print shop", { exact: true })).toHaveClass(/sr-only/)
    await expect(
      page.getByRole("combobox", { name: "Shop name, city or postal code" }),
    ).toBeVisible()
  })

test("without a search the introduction stays (desktop and tablet)", async ({ page }, info) => {
  test.skip(isPhone(info), "phones open on the map (D-026)")
  await page.goto("/explore")
  await expect(page.getByRole("heading", { level: 1, name: "Find a print shop" })).toBeVisible()
})

test("an empty scope sits beside the static plate with the searched place marked", async ({
  page,
}) => {
  await page.goto("/explore?place=rotterdam")
  await expect(page.getByRole("main")).toContainText("No shops within 15 km of Rotterdam yet.")
  const plate = page.getByTestId("scope-plate")
  await expect(plate).toBeVisible()
  await expect(plate.locator('[data-mark="place"]')).toHaveCount(1)
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("phones keep the map first after a search (D-026)", async ({ page }, info) => {
  test.skip(!isPhone(info), "the phone shell")
  await page.goto("/explore?place=ghent")
  await expect(page.getByRole("region", { name: "Map of these results" })).toBeVisible()
})
