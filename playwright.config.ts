import { existsSync } from "node:fs"
import { join } from "node:path"

import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test"

// Local database credentials (`pnpm db:env`, gitignored) for tests that need them, such as the bundle secret scan.
// next build and next start read .env.local themselves; CI writes it with `pnpm bootstrap` as well.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")
// The production build serves on :3100, so that is the site's origin for the build and the tests: canonical and Open
// Graph links, and the admin refusal page that Proxy fetches from this origin (ticket 16).
process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3100"
// Ticket 22: the build draws street tiles from a TileJSON that tests/e2e/fixtures.ts answers (empty tiles, so no test
// depends on map data), unless a run sets its own (the evidence run against a local tile server, MAP-TILES.md).
process.env.NEXT_PUBLIC_MAP_TILES_URL ||= "http://localhost:3100/e2e-tiles/streets.json"
// Ticket 64, gap test G1: server secrets that change nothing here without their other settings (no SMTP_HOST, no
// MEDIA_STORE=r2, no geocoder) get canary values, so the bundle scan (shop-profile.spec) can look for their values too.
for (const name of [
  "SMTP_PASSWORD",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "GEOCODER_API_KEY",
])
  process.env[name] ||= `e2e-canary-${name.toLowerCase()}-5f3a9c`

// Production build, served on :3100. It is always rebuilt and never reuses a running server, so a stale build cannot pass.
// Uses the installed Google Chrome (no browser download, as docs/brand/tools/axe-check.mjs).
// On a machine without Chrome: `pnpm exec playwright install chromium` and drop `channel`.
// Widths: CLAUDE.md requires 360, 390, 768, 1280 and 1440; TEST-SEAMS S7 names 1440x900, 390x844 and 360x780.
// Journeys (tests tagged @journey) also run on WebKit as an iPhone and on desktop Firefox (ticket 02); those browsers
// come from `pnpm exec playwright install webkit firefox`.
// metadata.evidence: which screenshots `pnpm test:e2e:evidence` keeps (all states, or the page only).
type Project = NonNullable<PlaywrightTestConfig["projects"]>[number]
// Ticket 25: publishing changes what every other test reads (counts, lists, profiles), so it runs alone, after them.
const PUBLISHING = /publishing\.spec\.ts/
const phone = { hasTouch: true, isMobile: true }
const project = (
  width: number,
  height: number,
  colorScheme: "light" | "dark",
  evidence: "full" | "page",
  extra: object = {},
): Project => ({
  name: `${width}x${height}-${colorScheme}`,
  testIgnore: PUBLISHING,
  metadata: { evidence },
  use: { channel: "chrome", viewport: { width, height }, colorScheme, ...extra },
})

// Which way to give Firefox a WebGL on Linux CI. Headless it has none on GitHub's runner ("Exhausted GL driver options",
// run of 2026-12-07), prefs and Mesa or not; headed on a virtual display it has. So ci.yml sets xvfb and runs the suite
// under xvfb-run; locally and unset it is the plain headless run (macOS has WebGL). The E2E subset workflow's `variant`
// input tries the others: xvfb-software adds LIBGL_ALWAYS_SOFTWARE (set by the workflow), xvfb-gl-prefs adds software
// rendering prefs (all three xvfb variants made WebGL on the runner).
const firefoxVariant = process.env.PW_FIREFOX_VARIANT || "prefs"
if (!["prefs", "xvfb", "xvfb-software", "xvfb-gl-prefs"].includes(firefoxVariant))
  throw new Error(`PW_FIREFOX_VARIANT: unknown variant "${firefoxVariant}"`)
const firefoxPrefs = {
  "webgl.force-enabled": true,
  "webgl.disabled": false,
  ...(firefoxVariant === "xvfb-gl-prefs" && {
    "gfx.webrender.software": true,
    "layers.acceleration.force-enabled": true,
  }),
}

const projects: Project[] = [
  project(1440, 900, "light", "full"),
  project(1440, 900, "dark", "full"),
  project(1280, 800, "light", "page"),
  project(1280, 800, "dark", "page"),
  project(768, 1024, "light", "page"),
  project(768, 1024, "dark", "page"),
  project(390, 844, "light", "full", phone),
  project(390, 844, "dark", "full", phone),
  project(360, 780, "light", "page", phone),
  project(360, 780, "dark", "page", phone),
  {
    name: "webkit-iphone-13",
    grep: /@journey/,
    testIgnore: PUBLISHING,
    use: devices["iPhone 13"],
  },
  {
    name: "firefox-1280x800",
    grep: /@journey/,
    testIgnore: PUBLISHING,
    use: {
      browserName: "firefox",
      viewport: { width: 1280, height: 800 },
      // The map needs WebGL: see the variants above for how it gets one on the Linux runner.
      headless: !firefoxVariant.startsWith("xvfb"),
      launchOptions: { firefoxUserPrefs: firefoxPrefs },
    },
  },
]

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: "list",
  use: { baseURL: "http://localhost:3100" },
  webServer: [
    {
      command: "pnpm build && pnpm start --port 3100",
      url: "http://localhost:3100",
      reuseExistingServer: false,
      timeout: 240_000,
    },
    // Ticket 102 (ADR-0007 amendment of 2026-11-19): the publishing project's server, a second process from the same
    // build, started after the first. Its wall clock runs 20 s behind its monotonic clock (tests/e2e/clock-skew.cjs),
    // so a cache that compares the two keeps a profile rendered up to 20 s before a change; and a change made through
    // :3100 (an emailed link opens there) must show here, as across the instances of a host. Sign-in codes allow a step
    // either way (lib/auth/totp.ts); expiry times are tested on the true clock in the other projects.
    {
      command: "pnpm start --port 3101",
      url: "http://localhost:3101",
      env: {
        CLOCK_SKEW_MS: "-20000",
        // __dirname: Playwright loads this config as CommonJS (package.json has no "type": "module").
        NODE_OPTIONS:
          `${process.env.NODE_OPTIONS ?? ""} --require "${join(__dirname, "tests/e2e/clock-skew.cjs")}"`.trim(),
      },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    // Owner 2026-11-19, section 11: a third process from the same build whose database never answers (a closed local
    // port), for what a visitor gets when the backend fails after a streamed page has begun (backend-failure.spec.ts).
    {
      command: "pnpm start --port 3102",
      url: "http://localhost:3102/about",
      env: Object.fromEntries(
        ["DATABASE_URL", "DATABASE_URL_PUBLIC", "DATABASE_URL_APP", "DATABASE_URL_AUTH"].map(
          (name) => [name, "postgres://atlas_unreachable:none@127.0.0.1:9/atlas"],
        ),
      ),
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
  projects: [
    ...projects,
    {
      name: "publishing",
      testMatch: PUBLISHING,
      dependencies: projects.map((p) => p.name!),
      use: {
        baseURL: "http://localhost:3101",
        channel: "chrome",
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
})
