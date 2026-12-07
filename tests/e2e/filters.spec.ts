import type { Page } from "@playwright/test"

import { expect, test } from "./fixtures"
import {
  expectAccessible,
  expectNoOverflow,
  isPhone,
  JOURNEY,
  once,
  oncePerEngine,
  settle,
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
    await page.evaluate(() => Object.assign(window, { stillHere: true })) // gone if the page reloads
    await facet(page, "Process").click()
    await filters(page).getByText("Offset", { exact: true }).click()
    await filters(page).getByRole("button", { name: "Apply filters" }).click()
    await expect(page).toHaveURL(/process=offset/)
    expect(await page.evaluate(() => "stillHere" in window)).toBe(true) // a client-side navigation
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
    // The form shows the link's state, not what was switched on before (FR-008).
    await expect(filters(page).getByRole("switch", { name: "In-house only" })).not.toBeChecked()
    await expect(page.getByRole("main")).toContainText("Demo Offset Works 03")
    await applied.getByRole("link", { name: "Clear all" }).click()
    await expect(page).toHaveURL(/\/explore\?place=ghent$/)
    await page.goBack()
    await expect(page).toHaveURL(/process=offset/)
    await facet(page, "Process").click()
    await expect(filters(page).getByRole("button", { name: "Offset" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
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
    await expect(sheet.getByRole("button", { name: "Digital" })).toHaveAttribute(
      "aria-pressed",
      "false",
    )
    await sheet.getByText("Digital", { exact: true }).click()
    await show.click()
    await expect(page).toHaveURL(/process=digital/)
    expect(await count(page)).toBe(expected)
    expect((await cardNames(page)).length).toBe(expected)
    const trigger = page.getByRole("button", { name: "Filters (1)" })
    await trigger.click()
    await page.keyboard.press("Escape")
    await expect(trigger).toBeFocused()
    // Closed without Show, the sheet forgets what was changed: it opens on the link's filters and count.
    await trigger.click()
    await sheet.getByRole("button", { name: "Reset" }).click()
    await expect(sheet.getByRole("button", { name: "Digital" })).toHaveAttribute(
      "aria-pressed",
      "false",
    )
    await page.keyboard.press("Escape")
    await trigger.click()
    await expect(sheet.getByRole("button", { name: "Digital" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await expect(sheet.getByRole("button", { name: `Show ${expected} shops` })).toBeVisible()
    await page.keyboard.press("Escape")
  },
)

// A sheet taller than the screen has its top, with the heading and the first choices, out of reach: on a phone as short
// as an iPhone's Safari (664 px) the click on "Digital" never found the button in the viewport (CI, WebKit on Linux).
test(
  "phones: the sheet fits the screen, and what does not fit scrolls inside it",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(!isPhone(info), "the sheet is the phone layout")
    await page.goto("/explore?place=ghent")
    await page.getByRole("button", { name: "Filters", exact: true }).click()
    const sheet = page.getByRole("dialog", { name: "Filters" })
    await expect(sheet).toBeVisible()
    await settle(page) // the slide-in
    const box = (await sheet.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height)
    await expect(sheet.getByRole("heading", { name: "Filters" })).toBeInViewport()
    await expect(sheet.getByRole("button", { name: "Digital" })).toBeInViewport()
    await expect(sheet.getByRole("button", { name: /^Show / })).toBeInViewport()
  },
)

test("counts equal the cards for every tested combination, scope steps included", async ({
  page,
}, info) => {
  once(info)
  // TEST-SEAMS J4: a link may name a member of a group on its own.
  await page.goto("/explore?place=ghent&process=offset_sheetfed")
  expect(await cardNames(page)).toEqual(
    expect.arrayContaining(["Demo Print House 01", "Demo Offset Works 03"]),
  )
  await expect(page.getByRole("list", { name: "Applied filters" })).toContainText(
    "Offset (sheetfed)",
  )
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
  await page.goto("/explore?place=ghent&process=digital&inHouse=1&trade=1")
  if (isPhone(info)) {
    await page.getByRole("button", { name: "Filters (3)" }).click()
    await expect(page.getByRole("dialog", { name: "Filters" })).toBeVisible()
  } else {
    await facet(page, "Process").click()
  }
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "J2 on a phone: Offset and in-house only in the sheet, then a reload keeps both",
  JOURNEY,
  async ({ page }, info) => {
    test.skip(!isPhone(info), "the sheet is the phone layout")
    await page.goto("/explore?place=ghent")
    await page.getByRole("button", { name: "Filters", exact: true }).click()
    const sheet = page.getByRole("dialog", { name: "Filters" })
    await sheet.getByText("Offset", { exact: true }).click()
    await sheet.getByText("In-house only", { exact: true }).click()
    await expect(sheet.getByRole("switch", { name: "In-house only" })).toBeChecked()
    await sheet.getByRole("button", { name: /^Show / }).click()
    await expect(page).toHaveURL(/process=offset.*inHouse=1/)
    const before = await cardNames(page)
    await page.reload()
    await expect(page.getByRole("button", { name: "Filters (2)" })).toBeVisible()
    const names = await cardNames(page)
    expect(names).toEqual(before) // the same results after a reload (J2)
    expect(names).toContain("Demo Print House 01")
    expect(names).not.toContain("Demo Offset Works 03")
    expect(await count(page)).toBe(names.length)
  },
)

test("keyboard: open a group, press a value, apply; the focus ring shows on each control", async ({
  page,
}, info) => {
  test.skip(isPhone(info), "the keyboard path is checked on wide screens")
  await page.goto("/explore?place=ghent")
  // The chips become toggle buttons once the page runs; before that they are the no-JavaScript checkboxes, and the
  // disclosure opens natively either way. Wait for the page to run, so Tab lands on the button (this failed under
  // load): In-house only becomes the Radix switch, which has a data-state; the no-JavaScript input has none.
  const inHouse = filters(page).getByRole("switch", { name: "In-house only" })
  await expect(inHouse).toHaveAttribute("data-state", "unchecked")
  await facet(page, "Process").focus()
  await page.keyboard.press("Enter")
  await page.keyboard.press("Tab")
  const digital = filters(page).getByRole("button", { name: "Digital" })
  await expect(digital).toBeFocused()
  await expect(digital).toHaveCSS("outline-style", "solid")
  await expect(digital).toHaveCSS("outline-width", "3px") // J5: at least 2px
  await page.keyboard.press("Space")
  await expect(digital).toHaveAttribute("aria-pressed", "true")
  await inHouse.focus()
  await page.keyboard.press("Space")
  await expect(inHouse).toBeChecked()
  await expect(inHouse).toHaveCSS("outline-style", "solid")
  await filters(page).getByRole("button", { name: "Apply filters" }).press("Enter")
  await expect(page).toHaveURL(/process=digital.*inHouse=1/)
})

// Ticket 62 (FR-007, COPY §5; owner ruling 2026-11-29): "Serves the trade (as reported)" keeps the shops that report the
// client type `trade` (D09 owner reported, D03 imported). It is in the link, the count equals the cards, a reload keeps
// it, its pill removes it; it is an audience, not a capability, so no card shows it.
const TRADE = "Serves the trade (as reported)"
test("Serves the trade (as reported): in the link, counted, kept on reload, removable", async ({
  page,
}, info) => {
  await page.goto("/explore?place=ghent")
  if (isPhone(info)) {
    await page.getByRole("button", { name: "Filters", exact: true }).click()
    const sheet = page.getByRole("dialog", { name: "Filters" })
    await sheet.getByText(TRADE, { exact: true }).click()
    await expect(sheet.getByRole("switch", { name: TRADE })).toBeChecked()
    await sheet.getByRole("button", { name: "Show 2 shops" }).click()
  } else {
    const trade = filters(page).getByRole("switch", { name: TRADE })
    await expect(trade).toHaveAttribute("data-state", "unchecked") // the page runs
    await expect(trade).toHaveAccessibleDescription(/Not necessarily trade only\./)
    await filters(page).getByText(TRADE, { exact: true }).click()
    await expect(trade).toBeChecked()
    await filters(page).getByRole("button", { name: "Apply filters" }).click()
  }
  await expect(page).toHaveURL(/\/explore\?place=ghent&trade=1$/)
  const names = ["Demo Print Hub 09", "Demo Offset Works 03"]
  await expect.poll(() => cardNames(page)).toEqual(names)
  expect(await count(page)).toBe(names.length)
  const cards = page
    .getByRole("main")
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3 }) })
  await expect(cards.filter({ hasText: "Serves the trade" })).toHaveCount(0)
  await page.reload()
  expect(await cardNames(page)).toEqual(names)
  const applied = page.getByRole("list", { name: "Applied filters" })
  await expect(applied).toContainText(TRADE)
  await applied.getByRole("link", { name: `Remove ${TRADE} filter` }).click()
  await expect(page).toHaveURL(/\/explore\?place=ghent$/)
  expect((await cardNames(page)).length).toBeGreaterThan(names.length)
})

test.describe("the trade switch without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("is a checkbox of the GET form", async ({ page }, info) => {
    once(info)
    await page.goto("/explore?place=ghent")
    await filters(page).getByText(TRADE, { exact: true }).click()
    await filters(page).getByRole("button", { name: "Apply filters" }).click()
    await expect(page).toHaveURL(/\/explore\?place=ghent&trade=1$/)
    expect(await cardNames(page)).toEqual(["Demo Print Hub 09", "Demo Offset Works 03"])
  })
})
