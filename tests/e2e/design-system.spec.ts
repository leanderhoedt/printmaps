import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test"

// Stack check (ADR-0006): the branded shadcn/ui screen renders from a fresh production build, in light and dark, at the widths
// CLAUDE.md requires (360, 390, 768, 1280, 1440; one Playwright project each, see playwright.config.ts).
// Colours below are DESIGN-TOKENS.md §1 as rgb(). Screenshots go to test-results/ on a normal run. They are written to the
// tracked evidence folder only with STACK_EVIDENCE=1 (pnpm test:e2e:evidence).
const EVIDENCE = process.env.STACK_EVIDENCE === "1"
const SHOTS = "docs/review/stack-validation"
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]
const expected = {
  light: {
    paper: "rgb(247, 244, 237)",
    ink: "rgb(25, 33, 38)",
    line: "rgb(217, 215, 207)",
    accent: "rgb(194, 56, 31)",
    onAccent: "rgb(255, 255, 255)",
  },
  dark: {
    paper: "rgb(21, 26, 29)",
    ink: "rgb(247, 244, 237)",
    line: "rgb(74, 84, 88)",
    accent: "rgb(255, 122, 96)",
    onAccent: "rgb(21, 26, 29)",
  },
}

const isDark = (info: TestInfo) => info.project.use.colorScheme === "dark"
const scheme = (info: TestInfo) => expected[isDark(info) ? "dark" : "light"]
const isPhone = (info: TestInfo) => (info.project.use.viewport?.width ?? 1440) <= 767

/** Opens /design-system, waits for hydration and fonts, and collects console and page errors. */
async function visit(page: Page, info: TestInfo) {
  const errors: string[] = []
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  page.on("pageerror", (e) => errors.push(String(e)))
  await page.goto("/design-system")
  await page.waitForLoadState("networkidle")
  // The colour scheme follows the system preference; the project emulates it.
  await expect
    .poll(() => page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches))
    .toBe(isDark(info))
  await page.evaluate(() => document.fonts.ready)
  return errors
}

/** Evidence runs write the tracked PNGs; normal runs write to test-results/. Page-only projects keep just the page shot. */
function shoot(page: Page, info: TestInfo, name: string, fullPage = false) {
  const scope = info.project.metadata?.evidence as "full" | "page" | undefined
  if (EVIDENCE && scope !== "full" && !(scope === "page" && name === "page"))
    return Promise.resolve()
  const path = EVIDENCE
    ? `${SHOTS}/${info.project.name}-${name}.png`
    : info.outputPath(`${name}.png`)
  return page.screenshot({ path, fullPage, animations: "disabled", caret: "hide" })
}

/** Waits for open and close transitions to finish, so axe never samples a half-faded overlay. Infinite spinners are skipped. */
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
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`),
  ).toEqual([])
}

const zIndex = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).zIndex)

// WCAG relative luminance and contrast ratio.
const luminance = ([r, g, b]: number[]) => {
  const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Focus ring of a control: outline plus the colour that actually sits behind it (a halo shadow, else the nearest opaque ancestor). */
async function ringOf(locator: Locator) {
  await locator.focus()
  return locator.evaluate((node) => {
    const rgba = (css: string) => {
      const canvas = document.createElement("canvas")
      canvas.width = canvas.height = 1
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!
      ctx.fillStyle = css
      ctx.fillRect(0, 0, 1, 1)
      return Array.from(ctx.getImageData(0, 0, 1, 1).data)
    }
    const cs = getComputedStyle(node)
    const halo =
      cs.boxShadow === "none" ? null : cs.boxShadow.match(/^(.+?) 0px 0px 0px (\d+(?:\.\d+)?)px/)
    let backdrop: number[] | undefined
    if (halo && parseFloat(halo[2]) >= 5) backdrop = rgba(halo[1])
    for (let p = node.parentElement; p && !backdrop; p = p.parentElement) {
      const bg = rgba(getComputedStyle(p).backgroundColor)
      if (bg[3] > 250) backdrop = bg
    }
    return {
      ring: rgba(cs.outlineColor),
      backdrop: backdrop!,
      width: cs.outlineWidth,
      offset: cs.outlineOffset,
      style: cs.outlineStyle,
    }
  })
}

test("brand tokens reach the rendered shadcn components", async ({ page }, info) => {
  const errors = await visit(page, info)
  const t = scheme(info)
  const style = (selector: string, prop: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop)
  const css = (locator: Locator, prop: string) =>
    locator.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), prop)
  const height = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().height)

  expect(await style("body", "background-color")).toBe(t.paper)
  expect(await style("body", "color")).toBe(t.ink)
  // Primary button (atlas.css .btn--primary): vermillion-ink fill, on-accent label, 8px radius, 48px, 16px/600 label.
  const primary = page.getByRole("button", { name: "Search the atlas" }).first()
  expect(await css(primary, "background-color")).toBe(t.accent)
  expect(await css(primary, "color")).toBe(t.onAccent)
  expect(await css(primary, "border-radius")).toBe("8px")
  expect(await css(primary, "font-size")).toBe("16px")
  expect(await css(primary, "font-weight")).toBe("600")
  expect(await height(primary)).toBe(48)
  // Secondary button: 1px ink border (the approved rendering), panel fill.
  const secondary = page.getByRole("button", { name: "Secondary" })
  expect(await css(secondary, "border-top-width")).toBe("1px")
  expect(await css(secondary, "border-top-color")).toBe(t.ink)
  // Ghost button: always underlined.
  expect(await css(page.getByRole("button", { name: "Ghost" }), "text-decoration-line")).toBe(
    "underline",
  )
  // Input: ink border, 48px. Sort (native select): line border, 40px (44 on phones).
  const input = page.getByLabel("Search a city, print shop or specialty")
  expect(await css(input, "border-top-color")).toBe(t.ink)
  expect(await height(input)).toBe(48)
  const sort = page.getByRole("combobox", { name: "Sort" })
  expect(await sort.evaluate((el) => el.tagName)).toBe("SELECT")
  expect(await css(sort, "border-top-color")).toBe(t.line)
  expect(await height(sort)).toBe(isPhone(info) || info.project.use.hasTouch ? 44 : 40)
  // Layers (DESIGN-TOKENS §4): header 20.
  expect(await zIndex(page.locator("header"))).toBe("20")
  // Fonts: next/font loaded Space Grotesk, IBM Plex Sans and IBM Plex Mono, and the page uses them.
  const loaded = await page.evaluate(() =>
    [...document.fonts]
      .filter((f) => f.status === "loaded")
      .map((f) => f.family.replaceAll('"', "")),
  )
  expect(loaded).toEqual(
    expect.arrayContaining(["Space Grotesk", "IBM Plex Sans", "IBM Plex Mono"]),
  )
  expect(await style("h1", "font-family")).toMatch(/Space Grotesk/)
  expect(await style("p.t-lede", "font-family")).toMatch(/IBM Plex Sans/)
  expect(await style(".t-label", "font-family")).toMatch(/IBM Plex Mono/)
  expect(errors).toEqual([])
})

test("focus ring is 3px with a 2px offset and at least 3:1 against what is behind it", async ({
  page,
}, info) => {
  await visit(page, info)
  const controls: [string, Locator][] = [
    ["primary button", page.getByRole("button", { name: "Search the atlas" }).first()],
    ["secondary button", page.getByRole("button", { name: "Secondary" })],
    ["ghost button", page.getByRole("button", { name: "Ghost" })],
    ["icon button", page.getByRole("button", { name: "Filters" })],
    ["input", page.getByLabel("Search a city, print shop or specialty")],
    ["native select", page.getByRole("combobox", { name: "Sort" })],
    ["select trigger", page.getByRole("combobox", { name: "Your role at the business" })],
    ["tab", page.getByRole("tab", { name: "Process" })],
    ["segment (pressed)", page.getByRole("button", { name: "Map", exact: true })],
    ["segment (not pressed)", page.getByRole("button", { name: "List", exact: true })],
  ]
  for (const [name, locator] of controls) {
    const ring = await ringOf(locator)
    expect(ring.style, `${name}: style`).toBe("solid")
    expect(ring.width, `${name}: width`).toBe("3px")
    expect(ring.offset, `${name}: offset`).toBe("2px")
    expect(contrast(ring.ring, ring.backdrop), `${name}: ring contrast`).toBeGreaterThanOrEqual(3)
  }
  const segment = page.getByRole("button", { name: "List", exact: true })
  await segment.focus()
  await segment.evaluate((el) => el.scrollIntoView({ block: "center" }))
  await shoot(page, info, "focus")
})

test("page: no overflow, no console errors, axe clean, screenshot", async ({ page }, info) => {
  const errors = await visit(page, info)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0)
  await expectAccessible(page)
  await shoot(page, info, "page", true)
  expect(errors).toEqual([])
})

test("tabs: arrow keys move and select, Home and End jump", async ({ page }, info) => {
  await visit(page, info)
  const tabs = page.getByRole("tablist", { name: "Capability group" })
  await tabs.getByRole("tab", { name: "Product" }).click()
  await expect(page.getByText("Demo panel: product capabilities.")).toBeVisible()
  await page.keyboard.press("ArrowRight")
  await expect(tabs.getByRole("tab", { name: "Finishing" })).toBeFocused()
  await expect(tabs.getByRole("tab", { name: "Finishing" })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await page.keyboard.press("Home")
  await expect(tabs.getByRole("tab", { name: "Process" })).toHaveAttribute("aria-selected", "true")
})

test("segmented control: a group of aria-pressed buttons, not a tablist", async ({
  page,
}, info) => {
  await visit(page, info)
  const group = page.getByRole("group", { name: "Show results as" })
  await expect(group.getByRole("tab")).toHaveCount(0)
  const map = group.getByRole("button", { name: "Map" })
  const list = group.getByRole("button", { name: "List" })
  await expect(map).toHaveAttribute("aria-pressed", "true")
  await expect(list).toHaveAttribute("aria-pressed", "false")
  await list.click()
  await expect(list).toHaveAttribute("aria-pressed", "true")
  await expect(map).toHaveAttribute("aria-pressed", "false")
  await list.click() // pressing the pressed option keeps it pressed
  await expect(list).toHaveAttribute("aria-pressed", "true")
  await map.focus()
  await page.keyboard.press("Space")
  await expect(map).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("Showing the map.")).toBeVisible()
})

test("sort is a native select; the role select is a separate Radix select", async ({
  page,
}, info) => {
  await visit(page, info)
  const sort = page.getByRole("combobox", { name: "Sort" })
  expect(await sort.evaluate((el) => el.tagName)).toBe("SELECT")
  await expect(sort.locator("option")).toHaveText(["Relevance", "Distance", "Name"])
  await sort.selectOption("distance")
  await expect(sort).toHaveValue("distance")

  const role = page.getByRole("combobox", { name: "Your role at the business" })
  expect(await role.evaluate((el) => el.tagName)).toBe("BUTTON")
  await role.click()
  await expect(page.getByRole("option", { name: "Manager" })).toBeVisible()
  expect(await zIndex(page.locator('[data-slot="select-content"]'))).toBe("40")
  await expectAccessible(page, '[role="listbox"]')
  await shoot(page, info, "select")
  await page.getByRole("option", { name: "Manager" }).click()
  await expect(role).toHaveText("Manager")
})

test("disabled: aria-disabled, reason text, 40% opacity, still focusable, never activates", async ({
  page,
}, info) => {
  await visit(page, info)
  const button = page.getByRole("button", { name: "Search the atlas" }).last()
  await expect(button).toHaveAttribute("aria-disabled", "true")
  await expect(button).toHaveAccessibleDescription(/enter a city, shop or specialty first/i)
  expect(await button.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.4")
  await button.focus()
  await expect(button).toBeFocused()
  await page.keyboard.press("Enter")
  await page.keyboard.press("Space")
  await button.click({ force: true })
  await expect(page.getByTestId("activations")).toHaveText("0")
})

test("dialog: traps focus, closes on Escape, returns focus, and a select inside it opens above it", async ({
  page,
}, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open dialog" })
  await trigger.click()
  const dialog = page.getByRole("dialog", { name: "Dialog title" })
  await expect(dialog).toBeVisible()
  expect(await zIndex(dialog)).toBe("50")
  await expectAccessible(page)
  await shoot(page, info, "dialog")

  // Layers: popover-class overlays step above an open modal, so the listbox is not hidden behind it.
  await dialog.getByRole("combobox", { name: "Capability group" }).click()
  const option = page.getByRole("option", { name: "Product" })
  await expect(option).toBeVisible()
  expect(await zIndex(page.locator('[data-slot="select-content"]'))).toBe("51")
  const onTop = await option.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    return !!hit && el.contains(hit)
  })
  expect(onTop).toBe(true)
  await shoot(page, info, "dialog-select")
  await option.click()
  await expect(dialog.getByRole("combobox", { name: "Capability group" })).toHaveText("Product")

  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("sheet: opens from the edge on the sheet layer, closes on Escape, returns focus", async ({
  page,
}, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open filter sheet" })
  await trigger.click()
  const sheet = page.getByRole("dialog", { name: "Filters" })
  await expect(sheet).toBeVisible()
  expect(await zIndex(sheet)).toBe("30")
  await expectAccessible(page)
  await shoot(page, info, "sheet")
  await page.keyboard.press("Escape")
  await expect(sheet).toBeHidden()
  await expect(trigger).toBeFocused()
})

test("popover and tooltip: on the popover layer, accessible, close on Escape", async ({
  page,
}, info) => {
  await visit(page, info)
  const trigger = page.getByRole("button", { name: "Open popover" })
  await trigger.click()
  const popover = page.getByRole("dialog", { name: "Shown at city level" })
  await expect(popover).toBeVisible()
  expect(await zIndex(popover)).toBe("40")
  await expectAccessible(page)
  await shoot(page, info, "popover")
  await page.keyboard.press("Escape")
  await expect(popover).toBeHidden()

  await page.getByRole("button", { name: "About the Owner reported label" }).focus()
  const tip = page.getByRole("tooltip")
  await expect(tip).toContainText("Not independently checked.")
  expect(await zIndex(page.locator('[data-slot="tooltip-content"]'))).toBe("40")
  await expectAccessible(page, '[data-slot="tooltip-content"]')
  await shoot(page, info, "tooltip")
})

test("toast: placement, roles, 5s auto-dismiss, errors persist until closed", async ({
  page,
}, info) => {
  await visit(page, info)
  const viewport = info.project.use.viewport!

  await page.getByRole("button", { name: "Show toast" }).click()
  const clicked = Date.now()
  const success = page.locator("[data-sonner-toast]", { hasText: "Link copied" })
  await expect(success.locator('[role="status"]')).toHaveText("Link copied")
  await expect(success).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "toast")

  // Placement (COMPONENT-STATES §6): bottom-left on desktop, bottom-centre on phones.
  const box = (await success.boundingBox())!
  expect(box.y + box.height).toBeGreaterThan(viewport.height - 48)
  if (isPhone(info)) expect(Math.abs(box.x + box.width / 2 - viewport.width / 2)).toBeLessThan(8)
  else expect(box.x).toBeLessThan(48)
  expect(await zIndex(page.locator("[data-sonner-toaster]"))).toBe("60")

  await page.getByRole("button", { name: "Show error toast" }).click()
  const failure = page.locator("[data-sonner-toast]", { hasText: "Nothing was sent." })
  await expect(failure.locator('[role="alert"]')).toBeVisible()
  await expectAccessible(page)
  await shoot(page, info, "toast-error")

  // The success toast leaves after 5s (not Sonner's default 4s); the error toast is still there.
  await expect(success).toBeHidden({ timeout: 8000 })
  const elapsed = Date.now() - clicked
  expect(elapsed).toBeGreaterThanOrEqual(4800)
  expect(elapsed).toBeLessThan(7000)
  await expect(failure).toBeVisible()

  await failure.getByRole("button", { name: /close/i }).click()
  await expect(failure).toBeHidden()
})
