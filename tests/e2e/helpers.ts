import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page, type TestInfo } from "@playwright/test"

export const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]

/** Waits for open and close transitions to finish, so axe never samples a half-faded overlay. Infinite spinners are skipped. */
export const settle = (page: Page) =>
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
 * Every violation fails, whatever its impact (docs/02 rule 6, ADR-0006 "axe clean").
 */
export async function expectAccessible(page: Page, within?: string) {
  await settle(page)
  let axe = new AxeBuilder({ page }).withTags(WCAG)
  if (within) axe = axe.include(within).disableRules("region")
  const { violations } = await axe.analyze()
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([])
}

/** No horizontal page scroll at the current viewport. */
export async function expectNoOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0)
}

/** Server-side checks (plain HTTP) run once, in one project. */
export const once = (info: TestInfo) =>
  test.skip(info.project.name !== "1440x900-light", "server checks run once")
/** Browser behaviour that does not depend on the viewport: once in Chrome, plus WebKit and Firefox (tag it JOURNEY). */
export const oncePerEngine = (info: TestInfo) =>
  test.skip(
    /^\d+x\d+-(light|dark)$/.test(info.project.name) && info.project.name !== "1440x900-light",
    "browser checks run once per engine",
  )
/** Phone-width projects (below md). */
export const isPhone = (info: TestInfo) => (info.project.use.viewport?.width ?? 1440) <= 767
/** TEST-SEAMS journeys: these tests also run on WebKit and Firefox (playwright.config.ts). */
export const JOURNEY = { tag: "@journey" }

/**
 * The stored points of the city-level fixtures D10 (3.726, 51.05) and D14 (3.73, 51.052), db/seed.sql, as numbers in
 * any notation (trailing zeros or not), never a longer number such as Ghent's reference point 51.054 (ticket 14).
 */
export const STORED_POINTS = {
  D10: [/(?<![\d.])3\.7260*(?!\d)/, /(?<![\d.])51\.050*(?!\d)/],
  D14: [/(?<![\d.])3\.730*(?!\d)/, /(?<![\d.])51\.0520*(?!\d)/],
}
