import { test as base, type BrowserContext } from "@playwright/test"

// TEST-SEAMS ground rules: no ambient network. Every browser request may go to the local server only; anything else is
// aborted, and the test fails listing it. Specs import `test` and `expect` from here, not from @playwright/test (ESLint
// enforces it). Routing turns off the browser's HTTP cache for these tests, so every asset is fetched fresh.
/**
 * Where the e2e build's street tiles come from (playwright.config.ts): by default `/e2e-tiles/`, answered below with
 * empty tiles; in a real-tile run (MAP-TILES.md), a local `pmtiles serve`. A test routes it again to simulate an outage.
 */
const TILES_URL = process.env.NEXT_PUBLIC_MAP_TILES_URL ?? ""
export const E2E_TILES = TILES_URL ? `${new URL(".", TILES_URL).href}**` : "**/e2e-tiles/**"
/** A tile request (z/x/y) from that source. */
export const isTile = (url: string) =>
  url.startsWith(new URL(".", TILES_URL || "http://localhost:3100/e2e-tiles/").href) &&
  /\/\d+\/\d+\/\d+\.\w+/.test(url)
const tileJson = JSON.stringify({
  tilejson: "3.0.0",
  tiles: ["http://localhost:3100/e2e-tiles/{z}/{x}/{y}.mvt"],
  minzoom: 0,
  maxzoom: 15,
})

/** Ticket 22: answers the street tiles locally, empty, so the style loads and the credit shows; a test can route
 * E2E_TILES again to simulate an outage (a later route wins). */
async function streetTilesFor(context: BrowserContext) {
  if (TILES_URL.includes("/e2e-tiles/"))
    await context.route(E2E_TILES, (route) =>
      route.request().url().endsWith("/streets.json")
        ? route.fulfill({ contentType: "application/json", body: tileJson })
        : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }),
    )
}

/** Ticket 64 (owner 2026-11-18, "Finalize CSP"): collects every content security policy violation in the context. */
async function cspViolationsIn(context: BrowserContext) {
  const violations: string[] = []
  await context.exposeBinding("__cspViolation", (source, text: string) =>
    violations.push(`${source.page?.url() ?? ""}: ${text}`),
  )
  await context.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (e) =>
      (window as unknown as { __cspViolation: (t: string) => void }).__cspViolation(
        `${e.effectiveDirective} ${e.blockedURI}`,
      ),
    ),
  )
  return violations
}

/**
 * Owner 2026-11-19, section 11: every page on which the error page showed. A streamed page has answered 200 before a
 * part of it fails, so a status says nothing; the error boundary's page (`data-system-page="error"`) is what a visitor
 * sees instead of the content.
 */
async function errorPagesIn(context: BrowserContext) {
  const shown: string[] = []
  await context.exposeBinding("__errorPage", (source) => void shown.push(source.page?.url() ?? "?"))
  await context.addInitScript(() => {
    const report = () => {
      if (!document.querySelector('[data-system-page="error"]')) return
      observer.disconnect()
      void (window as unknown as { __errorPage: () => Promise<void> }).__errorPage()
    }
    const observer = new MutationObserver(report)
    observer.observe(document, { childList: true, subtree: true })
  })
  return shown
}

/** Aborts and collects every request outside localhost. */
async function outsideRequestsIn(context: BrowserContext) {
  const outside: string[] = []
  await context.route(
    (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
    (route) => {
      outside.push(route.request().url())
      return route.abort("blockedbyclient")
    },
  )
  return outside
}

/**
 * The same rules for a context a test opens itself (a second signed-in account): returns the check to run at its end.
 */
export async function guardContext(context: BrowserContext) {
  await streetTilesFor(context)
  const violations = await cspViolationsIn(context)
  const outside = await outsideRequestsIn(context)
  const errorPages = await errorPagesIn(context)
  return () => {
    base.expect(violations, "content security policy violations").toEqual([])
    base.expect(outside, "requests outside localhost").toEqual([])
    base.expect(errorPages, "pages that showed the error page").toEqual([])
  }
}

export const test = base.extend<{
  noAmbientNetwork: void
  streetTiles: void
  noCspViolation: void
  /** The pages on which the error page showed; none, unless the test expects it (owner 2026-11-19, section 11). */
  errorPagesShown: string[]
  /** A test that checks the error page itself (backend-failure.spec.ts). */
  errorPageExpected: boolean
}>({
  errorPageExpected: [false, { option: true }],
  // No test passes on a page whose content failed after the response began (owner 2026-11-19, section 11).
  errorPagesShown: [
    async ({ context, errorPageExpected }, use) => {
      const shown = await errorPagesIn(context)
      await use(shown)
      if (!errorPageExpected) base.expect(shown, "pages that showed the error page").toEqual([])
    },
    { auto: true },
  ],
  streetTiles: [
    async ({ context }, use) => {
      await streetTilesFor(context)
      await use()
    },
    { auto: true },
  ],
  // Every page any test opens runs under the content security policy without a violation, staff and owner pages, the
  // map and the forms included; one fails its test.
  noCspViolation: [
    async ({ context }, use) => {
      const violations = await cspViolationsIn(context)
      await use()
      base.expect(violations, "content security policy violations").toEqual([])
    },
    { auto: true },
  ],
  noAmbientNetwork: [
    async ({ context }, use) => {
      const outside = await outsideRequestsIn(context)
      await use()
      base.expect(outside, "requests outside localhost").toEqual([])
    },
    { auto: true },
  ],
})
export { expect } from "@playwright/test"
