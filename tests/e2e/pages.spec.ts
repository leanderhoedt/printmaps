import type { Page } from "@playwright/test"

import { RESULTS_LIST } from "../../lib/map/shell"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, once, oncePerEngine } from "./helpers"

// Ticket 15 (FR-008, FR-046, COMPONENT-STATES §2 Sort and §3 Pagination): the Explore list sorts by relevance (the
// default), distance or name, pages by cursor, and keeps both in the link, so Back and a shared link restore them.
// Ticket 91 (D-051): Show more is a link to the next cursor page; with JavaScript it appends that page in place.
const cardNames = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
const sort = (page: Page) => page.getByRole("combobox", { name: "Sort" })
const caption = (page: Page) => page.getByRole("main").getByText(/^Showing \d+–\d+ of \d+\.$/)
const more = (page: Page) => page.getByRole("link", { name: "Show more", exact: true })
/**
 * Show more as a person reaches it: once the page has settled (the map ready, the phone sheet sized), the results list
 * scrolled to its end (on phones it scrolls inside the sheet; the page itself does not move).
 */
const showMore = async (page: Page) => {
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 15_000,
  })
  await page.locator(`#${RESULTS_LIST}`).evaluate((list) => list.scrollTo(0, list.scrollHeight))
  await more(page).click()
}
const mapStatus = (page: Page) =>
  page.getByRole("region", { name: "Map of these results" }).getByRole("status")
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
    // A plain link to the next cursor page, which replaces the list: crawlers and pages without JavaScript follow it.
    await expect(more(page)).toHaveAttribute("href", /&cursor=/)
    await more(page).click()
    await expect(caption(page)).toHaveText("Showing 6–10 of 17.")
    await expect(page.getByRole("main").getByRole("list").first()).toHaveAttribute("start", "6")
  })

  test("Show more links walk the whole list without a repeat or a gap", async ({ page }, info) => {
    once(info)
    await page.goto("/explore?place=ghent&within=all")
    const all = await cardNames(page)
    await page.goto("/explore?place=ghent&within=all&pageSize=5")
    const seen = await cardNames(page)
    while (await more(page).count()) {
      const before = page.url()
      await more(page).click()
      await page.waitForURL((url) => url.href !== before) // a full page load without JavaScript
      seen.push(...(await cardNames(page)))
    }
    expect(seen).toEqual(all)
  })
})

test("Show more appends five at a time: focus, announcement, the map, Back, Forward and reload; accessible at every width", async ({
  page,
}) => {
  await page.goto("/explore?place=ghent&within=all")
  const all = await cardNames(page)
  expect(all).toHaveLength(17)
  await expect(mapStatus(page)).toHaveText(/^Map ready\. \d+ shops on the map\.$/)
  const onMap = await mapStatus(page).textContent()
  await page.goto("/explore?place=ghent&within=all&pageSize=5")
  await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
  for (const [range, first, said] of [
    ["1–10", 6, "5 more shops shown, 6 to 10."],
    ["1–15", 11, "5 more shops shown, 11 to 15."],
  ] as const) {
    await showMore(page)
    await expect(caption(page)).toHaveText(`Showing ${range} of 17.`)
    await expect(page).toHaveURL(/\/explore\?place=ghent&within=all&pageSize=5&cursor=/)
    await expect(
      page
        .locator("[data-shop-card]")
        .nth(first - 1)
        .getByRole("link")
        .first(),
    ).toBeFocused()
    await expect(page.getByRole("status").filter({ hasText: said })).toHaveCount(1)
  }
  await showMore(page)
  // Every shop once, in the full list's order; the map has them all; nothing more to show.
  await expect(
    page.getByRole("status").filter({ hasText: "2 more shops shown, 16 to 17." }),
  ).toHaveCount(1)
  expect(await cardNames(page)).toEqual(all)
  await expect(caption(page)).toHaveCount(0)
  await expect(more(page)).toHaveCount(0)
  await expect(mapStatus(page)).toHaveText(onMap!)
  await expectAccessible(page)
  await expectNoOverflow(page)
  // Back and Forward show the list as it was; a reload shows the page in the link, numbered on, with the way back.
  await page.goBack()
  await expect(caption(page)).toHaveText("Showing 1–15 of 17.")
  expect(await cardNames(page)).toEqual(all.slice(0, 15))
  await page.goForward()
  await expect(more(page)).toHaveCount(0)
  expect(await cardNames(page)).toEqual(all)
  await page.reload()
  await expect(caption(page)).toHaveText("Showing 16–17 of 17.")
  await expect(page.getByRole("main").getByRole("list").first()).toHaveAttribute("start", "16")
  await expect(page.locator("[data-shop-card] .marker").first()).toHaveText("16")
  await page.getByRole("link", { name: "Back to the start" }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent&within=all&pageSize=5$/)
  await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
})

test("Show more keeps the search's order and filters; another search starts over; a later page is not indexed", async ({
  page,
  request,
}, info) => {
  once(info)
  await page.goto("/explore?place=ghent&within=all&sort=name&pageSize=5")
  const first = await cardNames(page)
  await showMore(page)
  await expect(caption(page)).toHaveText("Showing 1–10 of 17.")
  await expect(page).toHaveURL(/sort=name&pageSize=5&cursor=/)
  const names = await cardNames(page)
  expect(names.slice(0, 5)).toEqual(first)
  expect(names).toEqual(byName(names))
  const later = page.url()
  await sort(page).selectOption("relevance")
  await expect(page).toHaveURL(/\/explore\?place=ghent&within=all&pageSize=5&sort=relevance$/) // no cursor
  await expect(caption(page)).toHaveText("Showing 1–5 of 17.")
  // A later page: followed, not indexed, its canonical the search itself.
  const html = await (await request.get(later)).text()
  expect(html.match(/<meta name="robots" content="([^"]+)"/)?.[1]).toContain("noindex")
  expect(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]).toMatch(
    /\/explore\?place=ghent&(amp;)?within=all&(amp;)?sort=name&(amp;)?pageSize=5$/,
  )
})

test("Show more keeps text, a filter and the phone's list view; arriving on a later page appends from there", async ({
  page,
}, info) => {
  const phone = (info.project.use.viewport?.width ?? 1280) < 768
  // Text (ticket 12), and on phones the list view the sheet keeps in the link.
  await page.goto(`/explore?q=demo&pageSize=5${phone ? "&view=list" : ""}`)
  const textFirst = await cardNames(page)
  await showMore(page)
  await expect(caption(page)).toHaveText(/^Showing 1–10 of \d+\.$/)
  await expect(page).toHaveURL(/[?&]q=demo&pageSize=5&cursor=/)
  if (phone) await expect(page).toHaveURL(/[&?]view=list/)
  expect((await cardNames(page)).slice(0, 5)).toEqual(textFirst)
  // A filter.
  await page.goto("/explore?place=ghent&within=all&process=digital&pageSize=2")
  const total = Number((await caption(page).textContent())!.match(/of (\d+)/)![1])
  expect(total).toBeGreaterThan(2)
  await showMore(page)
  await expect(page).toHaveURL(/process=digital&pageSize=2&cursor=/)
  await expect(page.locator("[data-shop-card]")).toHaveCount(Math.min(4, total))
  // The range shows while the list holds less than every result.
  if (total > 4) await expect(caption(page)).toHaveText(`Showing 1–4 of ${total}.`)
  else await expect(caption(page)).toHaveCount(0)
  // A later page opened from a link: Show more appends to it, and the way back to the start stays.
  await page.goto("/explore?place=ghent&within=all&pageSize=5")
  await page.goto((await more(page).getAttribute("href"))!)
  await expect(caption(page)).toHaveText("Showing 6–10 of 17.")
  await showMore(page)
  await expect(caption(page)).toHaveText("Showing 6–15 of 17.")
  await expect(page.getByRole("main").getByRole("list").first()).toHaveAttribute("start", "6")
  await expect(page.getByRole("link", { name: "Back to the start" })).toBeVisible()
})

test("widening the scope from a later page starts the wider list from its start", async ({
  page,
}, info) => {
  once(info)
  await page.goto("/explore?place=ghent&sort=name&pageSize=5")
  await page.goto((await more(page).getAttribute("href"))!) // the second page, as a shared link opens it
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
