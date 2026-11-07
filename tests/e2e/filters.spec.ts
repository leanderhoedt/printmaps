import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  once,
  oncePerEngine,
} from "./helpers"

// Ticket 13 (FR-007, AM-01, D-035; TEST-SEAMS S1, J2): Explore filters by process, product, finishing and region, with
// in-house only; the count always equals the cards; every filter is in the link; the form works without JavaScript;
// phones use a sheet with a live count.
const cardNames = (page: Page) =>
  page.getByRole("main").getByRole("listitem").getByRole("heading", { level: 3 }).allTextContents()
/** The number in the results count line ("14 shops within 15 km of Ghent", "3 shops listed"). */
const count = async (page: Page) => {
  const line = page
    .getByRole("main")
    .getByRole("status")
    .filter({ hasText: /^\d+ shops? / })
  return Number(/^\d+/.exec((await line.textContent()) ?? "")?.[0])
}
const filters = (page: Page) => page.getByRole("form", { name: "Filters" })
/** A facet's disclosure button ("Process", or "Process (2)" with values chosen). */
const facet = (page: Page, name: string) =>
  filters(page)
    .locator("summary")
    .filter({ hasText: new RegExp(`^${name}`) })

test(
  "J2: Offset, then in-house only; the count equals the cards; the link keeps both on reload",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(isPhone(info), "phones filter in the sheet (below)")
    await page.goto("/explore?place=ghent")
    await facet(page, "Process").click()
    await filters(page).getByText("Offset", { exact: true }).click()
    await filters(page).getByRole("button", { name: "Apply filters" }).click()
    await expect(page).toHaveURL(/process=offset/)
    let names = await cardNames(page)
    expect(names).toEqual(expect.arrayContaining(["Demo Print House 01", "Demo Offset Works 03"]))
    expect(await count(page)).toBe(names.length)
    await filters(page).getByText("In-house only", { exact: true }).click() // as a visitor does: the label
    await expect(filters(page).getByRole("switch", { name: "In-house only" })).toBeChecked()
    await filters(page).getByRole("button", { name: "Apply filters" }).click()
    await expect(page).toHaveURL(/process=offset.*inHouse=1/)
    names = await cardNames(page)
    expect(names).toContain("Demo Print House 01")
    expect(names).not.toContain("Demo Offset Works 03") // offset outsourced
    expect(await count(page)).toBe(names.length)
    await page.reload()
    expect(await cardNames(page)).toEqual(names)
    const applied = page.getByRole("list", { name: "Applied filters" })
    await expect(applied).toContainText("Offset")
    await expect(applied).toContainText("In-house only")
    await applied.getByRole("link", { name: "Remove In-house only filter" }).click()
    await expect(page).not.toHaveURL(/inHouse/)
    await expect(page.getByRole("main")).toContainText("Demo Offset Works 03")
    await applied.getByRole("link", { name: "Clear all" }).click()
    await expect(page).toHaveURL(/\/explore\?place=ghent$/)
  },
)

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test(
    "the filter form is a GET form: Digital filters, and the count equals the cards",
    JOURNEY,
    async ({ page }, info) => {
      oncePerEngine(info)
      await page.goto("/explore?place=ghent")
      await facet(page, "Process").click()
      await filters(page).getByText("Digital", { exact: true }).click()
      await filters(page).getByRole("button", { name: "Apply filters" }).click()
      await expect(page).toHaveURL(/\/explore\?place=ghent&process=digital$/)
      const names = await cardNames(page)
      expect(names).not.toContain("Demo Offset Works 03")
      expect(await count(page)).toBe(names.length)
    },
  )
})

test(
  "phones: the sheet counts live, Reset clears, Show applies and the trigger reports the count",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(!isPhone(info), "the sheet is the phone layout")
    await page.goto("/explore?place=ghent")
    const open = page.getByRole("button", { name: "Filters", exact: true })
    await open.click()
    const sheet = page.getByRole("dialog", { name: "Filters" })
    await sheet.getByText("Digital", { exact: true }).click()
    const show = sheet.getByRole("button", { name: /^Show \d+ shops?$/ })
    await expect(show).toBeVisible()
    const expected = Number(/\d+/.exec((await show.textContent())!)![0])
    await expectAccessible(page)
    await sheet.getByRole("button", { name: "Reset" }).click()
    await expect(sheet.getByRole("checkbox", { name: "Digital" })).not.toBeChecked()
    await sheet.getByText("Digital", { exact: true }).click()
    await show.click()
    await expect(page).toHaveURL(/process=digital/)
    expect(await count(page)).toBe(expected)
    expect((await cardNames(page)).length).toBe(expected)
    const trigger = page.getByRole("button", { name: "Filters (1)" })
    await trigger.click()
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
  },
)

test("counts equal the cards for every tested combination, scope steps included", async ({
  page,
}, info) => {
  once(info)
  for (const query of [
    "place=ghent&process=digital",
    "place=ghent&process=digital&process=offset",
    "place=ghent&process=digital&finishing=foil",
    "place=ghent&inHouse=1",
    "place=ghent&within=all&region=flemish-region",
    "region=walloon-region",
  ]) {
    await page.goto(`/explore?${query}`)
    const names = await cardNames(page)
    if (names.length) expect(await count(page), query).toBe(names.length)
    const widen = page.getByRole("link", {
      name: /^Include (\d+) more shops? up to (\d+) km away$/,
    })
    if (await widen.count()) {
      const adds = Number(/\d+/.exec((await widen.textContent())!)![0])
      await widen.click()
      expect((await cardNames(page)).length, `${query} widened`).toBe(names.length + adds)
    }
  }
})

test("filters are accessible and fit at every width, with the controls open", async ({
  page,
}, info) => {
  await page.goto("/explore?place=ghent&process=digital&inHouse=1")
  if (isPhone(info)) {
    await page.getByRole("button", { name: "Filters (2)" }).click()
    await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible()
  } else {
    await facet(page, "Process").click()
  }
  await expectAccessible(page)
  await expectNoOverflow(page)
})
