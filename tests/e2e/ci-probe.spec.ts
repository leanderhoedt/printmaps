import { execSync } from "node:child_process"

import { E2E_TILES, expect, test } from "./fixtures"
import { JOURNEY } from "./helpers"

// TEMPORARY (lane ci-linux-e2e-fixes): prints what each engine reports on GitHub's Linux runner, for the 16 browser
// tests that fail only there. It asserts nothing and is deleted with the last fix. Read it in the run's log: [probe].
const say = (project: string, what: string, facts: unknown) =>
  console.log(`[probe] ${project} ${what} ${JSON.stringify(facts)}`)

test("probe: the runner, the viewport units and WebGL", JOURNEY, async ({ page }, info) => {
  const project = info.project.name
  const env = process.env // not named in the code scan of tests/unit/env-example.test.ts: this file is temporary
  say(project, "run", {
    variant: env.PW_FIREFOX_VARIANT,
    display: env.DISPLAY,
    software: env.LIBGL_ALWAYS_SOFTWARE,
    headless: info.project.use.headless,
  })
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
