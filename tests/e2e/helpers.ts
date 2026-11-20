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
 * The coordinates of the city-level fixtures' stored points, D10 (3.726, 51.05) and D14 (3.73, 51.052) in db/seed.sql,
 * that appear in `text`: every decimal number is compared by value, so trailing zeros and float noise
 * (3.7260000000000004) are caught too (ticket 14). An empty list means no stored point leaked.
 */
export function storedPointsIn(text: string): number[] {
  const stored = [3.726, 51.05, 3.73, 51.052]
  return [...text.matchAll(/\d+\.\d+/g)]
    .map((m) => Number(m[0]))
    .filter((n) => stored.some((s) => Math.abs(n - s) < 1e-6))
}

/** Where `text` holds this point: its longitude followed by its latitude, compared by value (ticket 25). */
export function pointIn(text: string, [lng, lat]: [number, number]): number[][] {
  const numbers = [...text.matchAll(/-?\d+\.\d+/g)].map((m) => Number(m[0]))
  const near = (n: number | undefined, value: number) =>
    n !== undefined && Math.abs(n - value) < 1e-6
  return numbers.flatMap((n, i) => (near(n, lng) && near(numbers[i + 1], lat) ? [[n, lat]] : []))
}

/**
 * Ticket 102: the main e2e server, as a second instance beside the publishing project's own (:3101,
 * playwright.config.ts): a change made through one must show on the other.
 */
export const OTHER_SERVER = "http://localhost:3100"

/** The listing's map precision, as an editor changes it on its admin page (open already). */
export const PRECISION_LABEL = {
  exact: "Exact address",
  city: "City level",
  hidden: "Not on the map",
} as const

/** Fills the admin page's precision form and sends it, without waiting for the answer. */
export async function sendPrecision(page: Page, to: keyof typeof PRECISION_LABEL, reason: string) {
  const form = page.getByRole("region", { name: "Map precision" })
  await form.getByLabel("Show this listing at").selectOption({ label: PRECISION_LABEL[to] })
  await form.getByLabel("Reason").fill(reason)
  await form.getByRole("button", { name: "Change precision" }).click()
}

type Shift = { value: number; sources: string[] }
/** Tickets 101 and 103: records every layout shift of each page this page loads from now on (call before `goto`). */
export const recordShifts = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __shifts: Shift[] }
    w.__shifts = []
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as {
        value: number
        sources: { node?: Node; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[]
      }[])
        w.__shifts.push({
          value: e.value,
          sources: e.sources.map(
            (s) =>
              `${(s.node as Element | undefined)?.outerHTML?.slice(0, 60) ?? "?"}: ${Math.round(s.previousRect.x)},${Math.round(s.previousRect.y)} → ${Math.round(s.currentRect.x)},${Math.round(s.currentRect.y)}`,
          ),
        })
    }).observe({ type: "layout-shift", buffered: true })
  })

/** The layout shifts of the current page so far: their sum, and what moved (for the failure message). */
export async function shiftsSoFar(page: Page) {
  const shifts = await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts)
  return { sum: shifts.reduce((total, s) => total + s.value, 0), moved: JSON.stringify(shifts) }
}
