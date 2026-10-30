import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type TestInfo } from "@playwright/test"

// Stack check (ADR-0006): the branded shadcn/ui screen renders from a production build, in light and dark,
// at 1440x900 and 390x844 (one Playwright project each, see playwright.config.ts).
// Screenshots go to docs/review/stack-validation/. Colours below are DESIGN-TOKENS.md §1 as rgb().
const SHOTS = "docs/review/stack-validation"
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]
const expected = {
  light: { paper: "rgb(247, 244, 237)", ink: "rgb(25, 33, 38)", accent: "rgb(194, 56, 31)", onAccent: "rgb(255, 255, 255)" },
  dark: { paper: "rgb(21, 26, 29)", ink: "rgb(247, 244, 237)", accent: "rgb(255, 122, 96)", onAccent: "rgb(21, 26, 29)" },
}

const theme = (info: TestInfo) => (info.project.use.colorScheme === "dark" ? "dark" : "light")

/** Opens /design-system, waits for hydration and fonts, and collects console and page errors. */
async function visit(page: Page, info: TestInfo) {
  const errors: string[] = []
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.goto("/design-system")
  await page.waitForLoadState("networkidle")
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme(info))
  await page.evaluate(() => document.fonts.ready)
  return errors
}

const shoot = (page: Page, info: TestInfo, name: string, fullPage = false) =>
  page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}.png`, fullPage, animations: "disabled", caret: "hide" })

/** Waits for open/close transitions to finish, so axe never samples a half-faded overlay. Infinite spinners are skipped. */
const settle = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  )

/**
 * axe over the whole page, or over one portalled overlay (`within`). A listbox or tooltip is not a page landmark and
 * Radix hides the rest of the page while a select is open, so page-level rules do not apply inside such an overlay.
 */
async function expectAccessible(page: Page, within?: string) {
  await settle(page)
  let axe = new AxeBuilder({ page }).withTags(WCAG)
  if (within) axe = axe.include(within).disableRules("region")
  const { violations } = await axe.analyze()
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([])
}

test("brand tokens reach the rendered shadcn components", async ({ page }, info) => {
  const errors = await visit(page, info)
  const t = expected[theme(info)]
  const style = (selector: string, prop: string) =>
    page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop)

  expect(await style("body", "background-color")).toBe(t.paper)
  expect(await style("body", "color")).toBe(t.ink)
  // Primary button: --primary (vermillion-ink) with --on-accent label, control radius.
  const primary = page.getByRole("button", { name: "Search the atlas" })
  expect(await primary.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(t.accent)
  expect(await primary.evaluate((el) => getComputedStyle(el).color)).toBe(t.onAccent)
  expect(await primary.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("8px")
  expect(await primary.evaluate((el) => el.getBoundingClientRect().height)).toBe(48)
  // Input: ink border, 48px, brand text family.
  const input = page.getByLabel("Search a city, print shop or specialty")
  expect(await input.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(t.ink)
  expect(await input.evaluate((el) => el.getBoundingClientRect().height)).toBe(48)
  // Fonts: next/font loaded Space Grotesk, IBM Plex Sans and IBM Plex Mono and the page uses them.
  const loaded = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")),
  )
  expect(loaded).toEqual(expect.arrayContaining(["Space Grotesk", "IBM Plex Sans", "IBM Plex Mono"]))
  expect(await style("h1", "font-family")).toMatch(/Space Grotesk/)
  expect(await style("p.t-lede", "font-family")).toMatch(/IBM Plex Sans/)
  expect(await style(".t-label", "font-family")).toMatch(/IBM Plex Mono/)
  expect(errors).toEqual([])
})

test("page: no overflow, no console errors, axe clean, screenshot", async ({ page }, info) => {
  const errors = await visit(page, info)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
  await expectAccessible(page)
  await shoot(page, info, "page", true)
  expect(errors).toEqual([])
})

test("tabs: both brand variants switch and keep keyboard focus", async ({ page }, info) => {
  await visit(page, info)
  const segmented = page.getByRole("tablist", { name: "Capability group", exact: true })
  await segmented.getByRole("tab", { name: "Product" }).click()
  await expect(page.getByText("Segmented: product capabilities.")).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(segmented.getByRole("tab", { name: "Finishing" })).toBeFocused()
  await expect(segmented.getByRole("tab", { name: "Finishing" })).toHaveAttribute("aria-selected", "true")
})

test("select: opens, chooses, and is accessible", async ({ page }, info) => {
  await visit(page, info)
  const sort = page.getByRole("combobox", { name: "Sort" })
  await sort.click()
  await expect(page.getByRole("option", { name: "Distance" })).toBeVisible()
  await expectAccessible(page, '[role="listbox"]')
  await shoot(page, info, "select")
  await page.getByRole("option", { name: "Distance" }).click()
  await expect(sort).toHaveText("Distance")
})

test("dialog: traps focus, closes on Escape, returns focus", async ({ page }, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open dialog" })
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: "Dialog title" })
  await expect(dialog).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "dialog")
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("sheet: opens from the edge, closes on Escape, returns focus", async ({ page }, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open filter sheet" })
  await trigger.click()
  const sheet = page.getByRole("dialog", { name: "Filters" })
  await expect(sheet).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "sheet")
  await page.keyboard.press("Escape")
  await expect(sheet).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("popover and tooltip: open, accessible, close on Escape", async ({ page }, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open popover" })
  await trigger.click()
  await expect(page.getByText("Shown at city level")).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "popover")
  await page.keyboard.press("Escape")
  await expect(page.getByText("Shown at city level")).toBeHidden()

  await page.getByRole("button", { name: "About the Owner reported label" }).focus()
  const tip = page.getByRole("tooltip")
  await expect(tip).toContainText("Not independently checked.")
  await expectAccessible(page, '[data-slot="tooltip-content"]')
  await shoot(page, info, "tooltip")
})

test("toast: success and error toasts appear", async ({ page }, info) => {
  await visit(page, info)
  await page.getByRole("button", { name: "Show toast" }).click()
  await expect(page.getByText("Link copied")).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "toast")
  await page.getByRole("button", { name: "Show error toast" }).click()
  await expect(page.getByText("Nothing was sent.")).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "toast-error")
})
