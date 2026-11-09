import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, once, oncePerEngine } from "./helpers"

// Ticket 15 (FR-008, FR-046, COMPONENT-STATES §2 Sort and §3 Pagination): the Explore list sorts by relevance (the
// default), distance or name, pages by cursor, and keeps both in the link, so Back and a shared link restore them.
const cardNames = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
const sort = (page: Page) => page.getByRole("combobox", { name: "Sort" })
const caption = (page: Page) => page.getByRole("main").getByText(/^Showing \d+–\d+ of \d+\.$/)
/** search_shops' name order: lower case, then the id (the fixtures' names are plain ASCII). */
const byName = (names: string[]) =>
  [...names].sort((a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))

test(
  "Sort: relevance by default; Name reorders the list and goes in the link; Back restores relevance",
  JOURNEY,
  async ({ page }, info) => {
    oncePerEngine(info)
    await page.goto("/explore?place=ghent")
    await expect(sort(page)).toHaveValue("relevance")
    const relevance = await cardNames(page)
    expect(relevance[0]).toBe("Demo Print House 01")
    await sort(page).focus()
    await sort(page).selectOption("name")
    await expect(page).toHaveURL(/\/explore\?place=ghent&sort=name$/)
    await expect(page.getByRole("main")).toContainText("Sorted by name, never by payment.")
    const names = await cardNames(page)
    expect(names).toEqual(byName(relevance))
    await expect(sort(page)).toBeFocused() // a client-side navigation: the select keeps focus
    await page.goBack()
    await expect(page).toHaveURL(/\/explore\?place=ghent$/)
    await expect(sort(page)).toHaveValue("relevance")
    expect(await cardNames(page)).toEqual(relevance)
  },
)

test("without a place, Distance is offered but disabled, with the reason", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore")
  const distance = sort(page).getByRole("option", { name: "Distance (search a place first)" })
  await expect(distance).toBeDisabled()
})

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("Apply sends the chosen order, and the page links work", JOURNEY, async ({ page }, info) => {
    oncePerEngine(info)
    await page.goto("/explore?place=ghent&within=all&pageSize=5")
    await sort(page).selectOption("name")
    await page.getByRole("button", { name: "Apply", exact: true }).click()
    await expect(page).toHaveURL(/\/explore\?place=ghent&within=all&pageSize=5&sort=name$/)
    await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
    await page.getByRole("link", { name: "Show the next 5" }).click()
    await expect(caption(page)).toHaveText("Showing 6–10 of 17.")
  })
})

test("pages of five: numbered on, never repeating, and Back to the start; accessible at every width", async ({
  page,
}) => {
  await page.goto("/explore?place=ghent&within=all")
  const all = await cardNames(page)
  expect(all).toHaveLength(17)
  await page.goto("/explore?place=ghent&within=all&pageSize=5")
  await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
  const seen = await cardNames(page)
  for (const [n, range] of [
    [5, "6–10"],
    [5, "11–15"],
    [2, "16–17"],
  ] as const) {
    await page.getByRole("link", { name: `Show the next ${n}` }).click()
    await expect(caption(page)).toHaveText(`Showing ${range} of 17.`)
    seen.push(...(await cardNames(page)))
  }
  expect(seen).toEqual(all) // every shop once, in the full list's order
  // The last page: the list and its map number on from 16; no next link.
  await expect(page.getByRole("main").getByRole("list").first()).toHaveAttribute("start", "16")
  await expect(page.locator("[data-shop-card] .marker").first()).toHaveText("16")
  await expect(page.getByRole("link", { name: /^Show the next/ })).toHaveCount(0)
  await expectAccessible(page)
  await expectNoOverflow(page)
  await page.getByRole("link", { name: "Back to the start" }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent&within=all&pageSize=5$/)
  await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
})

test("widening the scope from a later page starts the wider list from its start", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore?place=ghent&sort=name&pageSize=5")
  await page.getByRole("link", { name: "Show the next 5" }).click()
  await expect(caption(page)).toHaveText("Showing 6–10 of 14.")
  await page.getByRole("link", { name: /^Include \d+ more shops? up to 60 km away$/ }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent&within=60&sort=name&pageSize=5$/)
  await expect(caption(page)).toHaveText("Showing 1–5 of 16.")
})

test("a page past the end of the list says so and leads back to the start", async ({
  page,
}, info) => {
  once(info)
  const past = btoa(
    JSON.stringify(["name", null, "zzzz", "ffffffff-ffff-4fff-8fff-ffffffffffff", 5, null]),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
  await page.goto(`/explore?place=ghent&sort=name&pageSize=5&cursor=${past}`)
  await expect(page.getByRole("main")).toContainText("No more shops past this point")
  await page.getByRole("link", { name: "Back to the start" }).click()
  await expect(caption(page)).toHaveText("Showing 1–5 of 14.")
})
