import { existsSync } from "node:fs"

import { defineConfig, type PlaywrightTestConfig } from "@playwright/test"

// Local Supabase credentials (`pnpm db:env`, gitignored) for tests that need them, such as the bundle secret scan.
// next build and next start read .env.local themselves; CI sets the same variables directly.
if (existsSync(".env.local")) process.loadEnvFile(".env.local")

// Production build, served on :3100. It is always rebuilt and never reuses a running server, so a stale build cannot pass.
// Uses the installed Google Chrome (no browser download, as docs/brand/tools/axe-check.mjs).
// On a machine without Chrome: `pnpm exec playwright install chromium` and drop `channel`.
// Widths: CLAUDE.md requires 360, 390, 768, 1280 and 1440; TEST-SEAMS S7 names 1440x900, 390x844 and 360x780.
// metadata.evidence: which screenshots `pnpm test:e2e:evidence` keeps (all states, or the page only).
type Project = NonNullable<PlaywrightTestConfig["projects"]>[number]
const phone = { hasTouch: true, isMobile: true }
const project = (
  width: number,
  height: number,
  colorScheme: "light" | "dark",
  evidence: "full" | "page",
  extra: object = {},
): Project => ({
  name: `${width}x${height}-${colorScheme}`,
  metadata: { evidence },
  use: { viewport: { width, height }, colorScheme, ...extra },
})

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: "list",
  use: { baseURL: "http://localhost:3100", channel: "chrome" },
  webServer: {
    command: "pnpm build && pnpm start --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 240_000,
  },
  projects: [
    project(1440, 900, "light", "full"),
    project(1440, 900, "dark", "full"),
    project(1280, 800, "light", "page"),
    project(768, 1024, "light", "page"),
    project(390, 844, "light", "full", phone),
    project(390, 844, "dark", "full", phone),
    project(360, 780, "light", "page", phone),
    project(360, 780, "dark", "page", phone),
  ],
})
