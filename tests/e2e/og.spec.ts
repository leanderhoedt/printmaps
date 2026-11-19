import type { APIRequestContext } from "@playwright/test"

import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 29 (FR-017, FR-040, FR-049, ADR-0009, COPY §10): link previews for the home page and shop profiles, over HTTP
// without a session: 1200×630 PNGs, the Open Graph and X tags pointing at them from the configured origin, and the same
// 404 for a suppressed and an unknown shop. Suppression's effect is in publishing.spec.ts.
test.beforeEach(({}, info) => once(info))

const SITE = "http://localhost:3100" // NEXT_PUBLIC_SITE_URL for the build under test (playwright.config.ts)

/** A PNG's width and height, read from its header (IHDR). */
async function png(request: APIRequestContext, path: string) {
  const response = await request.get(path)
  const body = await response.body()
  return {
    status: response.status(),
    type: response.headers()["content-type"],
    signature: body.subarray(0, 8).toString("hex"),
    width: body.readUInt32BE(16),
    height: body.readUInt32BE(20),
  }
}
const meta = async (request: APIRequestContext, path: string, key: string) => {
  const html = await (await request.get(path)).text()
  return html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]
}

test("the home and a shop each have a 1200×630 PNG preview", async ({ request }) => {
  for (const path of ["/opengraph-image", "/shops/demo-print-house-01/opengraph-image"])
    expect(await png(request, path), path).toEqual({
      status: 200,
      type: "image/png",
      signature: "89504e470d0a1a0a",
      width: 1200,
      height: 630,
    })
})

test("the pages point at their previews from the configured origin, with COPY §10's titles", async ({
  request,
}) => {
  expect(await meta(request, "/", "og:title")).toBe(
    "Print Shop Atlas: find print shops by place, process and craft",
  )
  expect(await meta(request, "/", "og:image")).toMatch(new RegExp(`^${SITE}/opengraph-image`))
  const shop = "/shops/demo-print-house-01"
  expect(await meta(request, shop, "og:title")).toBe(
    "Demo Print House 01: Ghent · Print Shop Atlas",
  )
  expect(await meta(request, shop, "og:image")).toMatch(
    new RegExp(`^${SITE}${shop}/opengraph-image`),
  )
  expect(await meta(request, shop, "og:image:width")).toBe("1200")
  expect(await meta(request, shop, "twitter:card")).toBe("summary_large_image")
  // N-7 (owner 2026-11-19): demo data says so in the link's own title; the e2e data are demo fixtures.
  expect(await meta(request, "/places/be/ghent", "og:title")).toBe(
    "Demo: print shops in Ghent · Print Shop Atlas",
  )
  expect(await meta(request, "/capabilities/digital", "og:title")).toBe(
    "Demo: Digital print shops · Print Shop Atlas",
  )
})

test("a suppressed shop's preview is the same 404 as a shop that never existed (K-11)", async ({
  request,
}) => {
  const [suppressed, unknown] = await Promise.all([
    request.get("/shops/demo-suppressed-15/opengraph-image"),
    request.get("/shops/no-such-listing-anywhere/opengraph-image"),
  ])
  expect(suppressed.status()).toBe(404)
  expect(unknown.status()).toBe(404)
  expect(suppressed.headers()["content-type"]).toBe(unknown.headers()["content-type"])
  expect(await suppressed.text()).toBe(await unknown.text())
})

// Ticket 42 (FR-040): city and capability pages have previews too; where the page answers 404, so does its image.
test("a city and a capability page each point at a 1200×630 PNG preview", async ({ request }) => {
  for (const page of ["/places/be/ghent", "/capabilities/digital"]) {
    expect(await png(request, `${page}/opengraph-image`), page).toEqual({
      status: 200,
      type: "image/png",
      signature: "89504e470d0a1a0a",
      width: 1200,
      height: 630,
    })
    expect(await meta(request, page, "og:image")).toMatch(
      new RegExp(`^${SITE}${page}/opengraph-image`),
    )
  }
})

test("a city or capability page that answers 404 has a 404 preview; an alias's redirects", async ({
  request,
}) => {
  for (const path of [
    "/places/be/no-such-place",
    "/places/nl/rotterdam", // in the gazetteer, no published shop
    "/capabilities/no-such-term",
    "/capabilities/risograph", // an inactive term
  ]) {
    expect((await request.get(path)).status(), path).toBe(404)
    expect((await request.get(`${path}/opengraph-image`)).status(), path).toBe(404)
  }
  const alias = await request.get("/places/be/gent/opengraph-image", { maxRedirects: 0 })
  expect(alias.status()).toBe(308)
  expect(new URL(alias.headers().location!, SITE).pathname).toBe("/places/be/ghent/opengraph-image")
})
