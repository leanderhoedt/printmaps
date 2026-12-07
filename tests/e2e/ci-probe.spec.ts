import { execSync } from "node:child_process"

import type { Page } from "@playwright/test"

import { E2E_TILES, expect, test } from "./fixtures"
import { isPhone, JOURNEY } from "./helpers"

// TEMPORARY (lane ci-linux-e2e-fixes): prints what each engine reports on GitHub's Linux runner, for the 16 browser
// tests that fail only there. It asserts nothing and is deleted with the last fix. Read it in the run's log: [probe].
const say = (project: string, what: string, facts: unknown) =>
  console.log(`[probe] ${project} ${what} ${JSON.stringify(facts)}`)

test("probe: the runner, the viewport units and WebGL", JOURNEY, async ({ page }, info) => {
  const project = info.project.name
  if (process.platform === "linux") {
    const run = (command: string) => {
      try {
        return execSync(command, { encoding: "utf8", timeout: 20_000 }).trim().split("\n")
      } catch {
        return ["(failed)"]
      }
    }
    say(
      project,
      "gl-libs",
      run("ldconfig -p | grep -E 'libGL|libEGL|libgbm|gallium|libOSMesa' | cut -c1-110"),
    )
    say(project, "gl-packages", run("dpkg -l | awk '/mesa|libgl1|libegl|libglx|xvfb/ {print $2}'"))
  }
  const heard: string[] = []
  page.on(
    "console",
    (m) =>
      heard.length < 15 &&
      m.type() !== "log" &&
      heard.push(`${m.type()}: ${m.text().slice(0, 240)}`),
  )
  page.on(
    "pageerror",
    (e) => heard.length < 15 && heard.push(`pageerror: ${e.message.slice(0, 240)}`),
  )
  await page.goto("/explore?place=ghent")
  await page.waitForTimeout(4_000) // the map's own try at WebGL
  say(project, "map", {
    state: await page.locator(".atlas-map").getAttribute("data-state"),
    heard,
  })
  const facts = await page.evaluate(() => {
    const unit = (u: string) => {
      const probe = document.createElement("div")
      probe.style.cssText = `position:fixed;top:0;left:0;width:1px;height:100${u};visibility:hidden`
      document.body.append(probe)
      const height = probe.getBoundingClientRect().height
      probe.remove()
      return height
    }
    const gl = (kind: string) => {
      const canvas = document.createElement("canvas")
      let creationError = ""
      canvas.addEventListener("webglcontextcreationerror", (e) => {
        creationError = (e as WebGLContextEvent).statusMessage
      })
      const context = canvas.getContext(kind) as WebGLRenderingContext | null
      const info = context?.getExtension("WEBGL_debug_renderer_info")
      return {
        ok: Boolean(context),
        creationError,
        renderer: info ? String(context!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : null,
      }
    }
    return {
      inner: [innerWidth, innerHeight],
      visual: [visualViewport?.width, visualViewport?.height],
      screen: [screen.width, screen.height],
      client: [document.documentElement.clientWidth, document.documentElement.clientHeight],
      dpr: devicePixelRatio,
      vh: unit("vh"),
      dvh: unit("dvh"),
      svh: unit("svh"),
      lvh: unit("lvh"),
      webgl: gl("webgl"),
      webgl2: gl("webgl2"),
      share: typeof navigator.share,
      touch: navigator.maxTouchPoints,
      ua: navigator.userAgent,
    }
  })
  say(project, "env", facts)
  expect(true).toBe(true)
})

test("probe: the phone filter sheet's size against the screen", JOURNEY, async ({ page }, info) => {
  if (!isPhone(info)) return
  await page.goto("/explore?place=ghent")
  await page.getByRole("button", { name: "Filters", exact: true }).click()
  const sheet = page.getByRole("dialog", { name: "Filters" })
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(1_000) // the slide-in
  const facts = await sheet.evaluate((el) => {
    const rect = el.getBoundingClientRect()
    const style = getComputedStyle(el)
    const inner = el.querySelector<HTMLElement>(".overflow-y-auto")
    return {
      inner: [innerWidth, innerHeight],
      sheet: [rect.top, rect.bottom, rect.height],
      css: [style.position, style.height, style.maxHeight, style.top, style.bottom],
      scroller: inner ? [inner.scrollHeight, inner.clientHeight] : null,
      buttons: [...el.querySelectorAll("button")]
        .slice(0, 4)
        .map((b) => [b.textContent?.slice(0, 12), Math.round(b.getBoundingClientRect().top)]),
      font: getComputedStyle(document.body).fontFamily.slice(0, 80),
    }
  })
  say(info.project.name, "filter-sheet", facts)
})

/** What the page's list and its touch events do while `swipe` runs one finger up the list. */
async function swipeProbe(page: Page, swipe: (x: number, y: number) => Promise<void>) {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/explore?place=ghent")
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 20_000,
  })
  await page
    .getByRole("group", { name: "Show results as" })
    .getByRole("button", { name: "List" })
    .click()
  await expect(page.locator(".results-shell")).toHaveAttribute("data-snap", "full")
  const list = page.locator("#results-list")
  const box = (await list.boundingBox())!
  await page.evaluate(() => {
    const seen: string[] = []
    Object.assign(window, { seen })
    for (const type of [
      "touchstart",
      "touchmove",
      "touchend",
      "touchcancel",
      "pointerdown",
      "pointercancel",
    ])
      addEventListener(
        type,
        (e) => {
          if (seen.length < 40)
            seen.push(
              `${type}${e.cancelable ? "" : " (not cancelable)"}${e.defaultPrevented ? " prevented" : ""}`,
            )
        },
        { capture: true, passive: true },
      )
  })
  const x = box.x + box.width / 2
  const y = box.y + 120
  const before = await page.evaluate(
    ([px, py]) => {
      const at = document.elementFromPoint(px!, py!)
      const list = document.querySelector<HTMLElement>("#results-list")!
      return {
        at: at ? `${at.tagName}.${String(at.className).slice(0, 40)}` : null,
        insideList: list.contains(at),
        list: [list.scrollHeight, list.clientHeight, list.scrollTop],
        listStyle: [getComputedStyle(list).overflowY, getComputedStyle(list).touchAction],
      }
    },
    [x, y],
  )
  await swipe(x, y)
  await expect
    .poll(() => list.evaluate((el) => el.scrollTop), { timeout: 3_000 })
    .toBeGreaterThan(0)
    .catch(() => undefined)
  const after = await page.evaluate(() => ({
    scrollTop: document.querySelector("#results-list")!.scrollTop,
    pageY: scrollY,
    events: (window as unknown as { seen: string[] }).seen,
  }))
  return { before, after }
}

test(
  "probe: ways to swipe a list with one finger",
  JOURNEY,
  async ({ page, browserName }, info) => {
    if (
      !isPhone(info) ||
      browserName !== "chromium" ||
      !info.project.name.startsWith("390x844-light")
    )
      return
    const client = await page.context().newCDPSession(page)
    const variants: Record<string, (x: number, y: number) => Promise<void>> = {
      "synthesizeScrollGesture (the test's own)": async (x, y) => {
        await client.send("Input.synthesizeScrollGesture", {
          x,
          y,
          yDistance: -200,
          gestureSourceType: "touch",
          speed: 1200,
        })
      },
      dispatchTouchEvent: async (x, y) => {
        await client.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        })
        for (let step = 1; step <= 10; step++) {
          await client.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x, y: y - step * 20 }],
          })
          await page.waitForTimeout(16)
        }
        await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
      },
      emulateTouchFromMouseEvent: async (x, y) => {
        const at = { x: Math.round(x), y: Math.round(y), button: "left" as const, clickCount: 1 }
        await client.send("Input.emulateTouchFromMouseEvent", { type: "mousePressed", ...at })
        for (let step = 1; step <= 10; step++) {
          await client.send("Input.emulateTouchFromMouseEvent", {
            type: "mouseMoved",
            ...at,
            y: at.y - step * 20,
          })
          await page.waitForTimeout(16)
        }
        await client.send("Input.emulateTouchFromMouseEvent", {
          type: "mouseReleased",
          ...at,
          y: at.y - 200,
        })
      },
    }
    for (const [name, swipe] of Object.entries(variants))
      say(info.project.name, `swipe ${name}`, await swipeProbe(page, swipe))
  },
)

/** basemap.spec.ts:137 as it runs, no waits added: the tiles asked for at each point, and their timeline. */
test("probe: the street tiles asked for after a zoom and after dark mode", async ({
  page,
}, info) => {
  if (info.project.name !== "1440x900-light") return
  const asked: string[] = []
  const beaconsAt: number[] = []
  page.on("request", (request) => {
    if (new URL(request.url()).pathname !== "/api/activity") return
    if ((request.postDataJSON() as { event?: string }).event === "map_tiles_failed")
      beaconsAt.push(asked.length)
  })
  await page.context().route(E2E_TILES, (route) => {
    const url = route.request().url()
    if (url.endsWith("/streets.json")) return route.fallback()
    asked.push(url.replace(/^.*e2e-tiles\//, ""))
    return asked.length % 2
      ? route.fulfill({ status: 503, body: "" })
      : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) })
  })
  await page.goto("/explore?place=ghent&bbox=3.725,51.052,3.737,51.059")
  await expect(page.locator(".atlas-map")).toHaveAttribute("data-state", "ready", {
    timeout: 20_000,
  })
  await expect.poll(() => beaconsAt.length).toBeGreaterThan(0)
  const before = asked.length
  const started = Date.now()
  const timeline: number[][] = []
  await page
    .getByRole("region", { name: "Map of these results" })
    .getByRole("button", { name: "Zoom in" })
    .click()
  await page.emulateMedia({ colorScheme: "dark" })
  for (let t = 0; t < 12; t++) {
    timeline.push([Date.now() - started, asked.length - before])
    await page.waitForTimeout(500)
  }
  say(info.project.name, "tiles", { before, timeline, beaconsAt, asked })
})
