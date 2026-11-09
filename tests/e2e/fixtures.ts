import { test as base } from "@playwright/test"

// TEST-SEAMS ground rules: no ambient network. Every browser request may go to the local server only; anything else is
// aborted, and the test fails listing it. Specs import `test` and `expect` from here, not from @playwright/test (ESLint
// enforces it). Routing turns off the browser's HTTP cache for these tests, so every asset is fetched fresh.
/** The street tiles' TileJSON the e2e build points at (playwright.config.ts): every tile is empty. */
export const E2E_TILES = "**/e2e-tiles/**"
const tileJson = JSON.stringify({
  tilejson: "3.0.0",
  tiles: ["http://localhost:3100/e2e-tiles/{z}/{x}/{y}.mvt"],
  minzoom: 0,
  maxzoom: 15,
})

export const test = base.extend<{ noAmbientNetwork: void; streetTiles: void }>({
  // Ticket 22: answers the street tiles locally, empty, so the style loads and the credit shows; a test can route
  // E2E_TILES again to simulate an outage (a later route wins).
  streetTiles: [
    async ({ context }, use) => {
      await context.route(E2E_TILES, (route) =>
        route.request().url().endsWith("/streets.json")
          ? route.fulfill({ contentType: "application/json", body: tileJson })
          : route.fulfill({ contentType: "application/x-protobuf", body: Buffer.alloc(0) }),
      )
      await use()
    },
    { auto: true },
  ],
  noAmbientNetwork: [
    async ({ context }, use) => {
      const outside: string[] = []
      await context.route(
        (url) => !["localhost", "127.0.0.1"].includes(url.hostname),
        (route) => {
          outside.push(route.request().url())
          return route.abort("blockedbyclient")
        },
      )
      await use()
      base.expect(outside, "requests outside localhost").toEqual([])
    },
    { auto: true },
  ],
})
export { expect } from "@playwright/test"
