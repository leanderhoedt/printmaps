import { defineConfig } from "@playwright/test"

// Production build served on :3100. Uses the installed Google Chrome (no browser download, as docs/brand/tools/axe-check.mjs).
// On a machine without Chrome: `pnpm exec playwright install chromium` and drop `channel`.
const phone = { width: 390, height: 844 }
const desktop = { width: 1440, height: 900 }

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  reporter: "list",
  use: { baseURL: "http://localhost:3100", channel: "chrome" },
  webServer: {
    command: "pnpm build && pnpm start --port 3100",
    url: "http://localhost:3100",
    reuseExistingServer: true,
    timeout: 240_000,
  },
  projects: [
    { name: "1440x900-light", use: { viewport: desktop, colorScheme: "light" } },
    { name: "1440x900-dark", use: { viewport: desktop, colorScheme: "dark" } },
    { name: "390x844-light", use: { viewport: phone, colorScheme: "light", hasTouch: true, isMobile: true } },
    { name: "390x844-dark", use: { viewport: phone, colorScheme: "dark", hasTouch: true, isMobile: true } },
  ],
})
