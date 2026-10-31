import { test as base } from "@playwright/test"

// TEST-SEAMS ground rules: no ambient network. Every browser request may go to the local server only; anything else is
// aborted, and the test fails listing it. Specs import `test` and `expect` from here, not from @playwright/test (ESLint
// enforces it). Routing turns off the browser's HTTP cache for these tests, so every asset is fetched fresh.
export const test = base.extend<{ noAmbientNetwork: void }>({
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
