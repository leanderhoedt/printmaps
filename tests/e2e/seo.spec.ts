import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 30 (FR-042, FR-019, FR-049; TEST-SEAMS S6): what search engines are told. The sitemap holds the public pages
// and exactly the published profiles; robots.txt keeps crawlers out of the admin, the owner dashboard, the API, reports
// and the sign-in flow, but not the link-preview images; an Explore variant is never indexed. Suppression's effect on
// the sitemap is in publishing.spec.ts.
test.beforeEach(({}, info) => once(info))

const SITE = "http://localhost:3100" // NEXT_PUBLIC_SITE_URL for the build under test (playwright.config.ts)

test("the sitemap lists the public pages and exactly the published profiles", async ({
  request,
}) => {
  const xml = await (await request.get("/sitemap.xml")).text()
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!)
  expect(urls.every((url) => url.startsWith(`${SITE}/`))).toBe(true)
  for (const page of ["/", "/explore", "/about", "/methodology", "/press"])
    expect(urls).toContain(new URL(page, SITE).href)
  expect(urls).not.toContain(new URL("/add-shop", SITE).href) // a form, not a page to find
  // The published set, as the public API lists it (published listings only, every place).
  const api = (await (await request.get("/api/shops?pageSize=50&sort=name")).json()) as {
    items: { slug: string }[]
    nextCursor: string | null
  }
  expect(api.nextCursor).toBeNull() // one page holds every published fixture
  const profiles = urls
    .filter((url) => url.includes("/shops/"))
    .map((url) => url.split("/shops/")[1])
  expect(profiles.sort()).toEqual(api.items.map((i) => i.slug).sort())
  for (const hidden of [
    "demo-suppressed-15",
    "demo-archived-16",
    "demo-draft-17",
    "demo-merged-20",
  ])
    expect(profiles).not.toContain(hidden)
})

test("robots.txt keeps crawlers out of private paths, not out of previews, and names the sitemap", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text()
  const disallowed = [...robots.matchAll(/^Disallow: (.+)$/gm)].map((m) => m[1]!.trim())
  for (const path of ["/admin", "/dashboard", "/api", "/report", "/login", "/auth"])
    expect(disallowed).toContain(path)
  for (const preview of ["/opengraph-image", "/shops/demo-print-house-01/opengraph-image"])
    expect(disallowed.some((path) => preview.startsWith(path))).toBe(false)
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`)
})

test("Explore's variants carry noindex; the plain Explore page has the site's rule", async ({
  request,
}) => {
  const robotsOf = async (path: string) =>
    (await (await request.get(path)).text()).match(/<meta name="robots" content="([^"]+)"/)?.[1]
  for (const variant of [
    "/explore?place=ghent",
    "/explore?process=digital",
    "/explore?place=ghent&sort=name",
  ])
    expect(await robotsOf(variant), variant).toContain("noindex")
  // Before the release gate the whole site is noindex (lib/seo.ts); the plain page follows the site's rule.
  expect(await robotsOf("/explore")).toBe(await robotsOf("/about"))
})
