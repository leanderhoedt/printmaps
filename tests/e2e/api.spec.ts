import type { APIRequestContext } from "@playwright/test"

import { expect, test } from "./fixtures"
import { once, storedPointsIn } from "./helpers"

// Ticket 15 (FR-046, FR-014, FR-049, docs/03 search API, TEST-SEAMS S1): /api/shops over HTTP against the production
// build. The same search as Explore, paged by cursor, with hard limits that answer 400 and name the parameter, public
// fields only and never a stored point. Server behaviour: it runs once.
test.beforeEach(({}, info) => once(info))

type Item = { id: string; name: string; distanceKm: number | null; marker: unknown }
type Answer = { items: Item[]; total: number; nextCursor: string | null }
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`

async function get(request: APIRequestContext, query: string) {
  const response = await request.get(`/api/shops?${query}`)
  return { status: response.status(), headers: response.headers(), text: await response.text() }
}
const ok = async (request: APIRequestContext, query: string) => {
  const answer = await get(request, query)
  expect(answer.status, `${query}: ${answer.text}`).toBe(200)
  return JSON.parse(answer.text) as Answer
}
/** Every page, following nextCursor. */
async function walk(request: APIRequestContext, query: string) {
  const pages: Answer[] = [await ok(request, query)]
  while (pages.at(-1)!.nextCursor && pages.length < 30)
    pages.push(
      await ok(request, `${query}&cursor=${encodeURIComponent(pages.at(-1)!.nextCursor!)}`),
    )
  return pages
}

test("answers 400 for every limit and malformed value, naming the parameter and nothing about the server", async ({
  request,
}) => {
  const cases: [string, string][] = [
    ["pageSize=10000", "pageSize"],
    ["pageSize=51", "pageSize"],
    ["pageSize=0", "pageSize"],
    ["pageSize=1e1", "pageSize"],
    [`place=${"a".repeat(81)}`, "place"],
    // Inherited names are parameters like any other. (Next.js drops a bare "__proto__" key before the route runs.)
    ["__proto__[x]=1", "__proto__[x]"],
    ["constructor=x", "constructor"],
    ["toString=1", "toString"],
    ["place=Nowhere", "place"],
    ["bbox=0,40,10,50", "bbox"], // 10° × 10°
    ["bbox=-180,-85,180,85", "bbox"], // the whole world sheet (geo-expansion ticket 18): never searched
    ["bbox=170,-20,-170,-10", "bbox"], // across the antimeridian
    ["bbox=3.65,51,3.8", "bbox"],
    ["bbox=a,b,c,d", "bbox"],
    ["bbox=3.65,91,3.8,92", "bbox"], // no latitude past 90
    ["bbox=3.8,51,3.65,51.1", "bbox"], // west past east
    ["bbox=0x1,51,3.8,51.1", "bbox"],
    ["place=ghent&radiusKm=80", "radiusKm"],
    ["place=ghent&radiusKm=2.5", "radiusKm"],
    ["radiusKm=15", "radiusKm"], // a radius without a place
    ["sort=distance", "sort"], // distance without a place
    ["sort=price", "sort"],
    ["process=offset_web", "process"], // a member term that is not active yet (D-035)
    ["process=<script>", "process"], // an unknown facet value (TEST-SEAMS S1)
    ["region=atlantis", "region"],
    ["inHouse=yes", "inHouse"],
    [`q=${"a".repeat(101)}`, "q"], // text search (ticket 12): at most 100 characters
    ["q=%25%25", "q"], // and no run of wildcards
    ["q=_", "q"],
    ["pageSize=5&pageSize=6", "pageSize"],
    ["cursor=garbage", "cursor"],
    ["place=ghent&cursor=' or 1=1 --", "cursor"],
  ]
  for (const [query, param] of cases) {
    const { status, headers, text } = await get(request, query)
    expect(status, query).toBe(400)
    expect(headers["content-type"], query).toContain("application/json")
    expect(headers["cache-control"], query).toBe("no-store")
    const body = JSON.parse(text) as { error: string; issues: { param: string }[] }
    expect(body.error, query).toBe("invalid_request")
    expect(
      body.issues.map((i) => i.param),
      query,
    ).toContain(param)
    expect(text, query).not.toMatch(/postgres|select |relation|stack|node_modules|at \w+ \(/i)
  }
  // A name cursor cannot continue the relevance order.
  const byName = await ok(request, "sort=name&pageSize=2")
  const crossed = await get(request, `cursor=${byName.nextCursor}`)
  expect(crossed.status).toBe(400)
  // A partial or ambiguous place names the places it could mean, each with where it is (geo-expansion ticket 03).
  const ambiguous = JSON.parse((await get(request, "place=Bru")).text) as {
    issues: { suggestions?: string[]; labels?: string[] }[]
  }
  expect(ambiguous.issues[0]!.suggestions).toContain("brussels")
  expect(ambiguous.issues[0]!.labels).toContain("Brussels, Brussels-Capital Region, Belgium")
})

test("returns public fields only, published listings only, and never a stored point", async ({
  request,
}) => {
  const queries = [
    "place=ghent",
    "place=ghent&radiusKm=30",
    "place=ghent&radiusKm=60",
    "place=ghent&radiusKm=all",
    "place=brussels&radiusKm=all",
    "place=Gent&sort=name",
    "bbox=3.65,51.0,3.8,51.1",
    "",
  ]
  for (const query of queries) {
    const { status, text } = await get(request, query)
    expect(status, query).toBe(200)
    expect(storedPointsIn(text), query).toEqual([]) // FR-014, ADR-0005: no city-level stored point, in any form
    const answer = JSON.parse(text) as Answer
    for (const item of answer.items)
      expect(Object.keys(item).sort(), query).toEqual([
        "distanceKm",
        "id",
        "isDemo",
        "marker",
        "name",
        "place",
        "postalCode",
        "precision",
        "slug",
        "url",
        "website",
      ])
    const ids = answer.items.map((i) => i.id)
    for (const hidden of [15, 16, 17, 20, 22])
      expect(ids, `${query} D${hidden}`).not.toContain(D(hidden))
  }
})

test("cursor pages concatenate to the whole list without a repeat or a gap, in every order", async ({
  request,
}) => {
  for (const query of [
    "place=ghent&radiusKm=all",
    "place=ghent&radiusKm=all&sort=name",
    "sort=name",
    "",
    "q=print", // ticket 12: the text tier joins the cursor
    "q=print&place=ghent&sort=distance",
  ]) {
    const all = await ok(request, query)
    const pages = await walk(request, `${query}&pageSize=2`)
    expect(
      pages.flatMap((p) => p.items.map((i) => i.id)),
      query,
    ).toEqual(all.items.map((i) => i.id))
    expect(pages.every((p) => p.total === all.total)).toBe(true)
    expect(pages.at(-1)!.nextCursor).toBeNull()
  }
})

test("finds a shop by name or alias, best match first; a cursor without the text is refused (ticket 12)", async ({
  request,
}) => {
  const names = async (query: string) => (await ok(request, query)).items.map((i) => i.name)
  expect((await names(`q=${encodeURIComponent("Démo Imprimerie")}`))[0]).toBe("Demo Imprimerie 11") // its alias
  expect(await names("q=Demo%20Drukkerj")).toEqual(["Demo Drukkerij 12"]) // a misspelling
  expect(await names("q=Dmeo%20Drkkrj")).toEqual([])
  const print = await ok(request, "q=print&pageSize=2")
  expect((await get(request, `cursor=${print.nextCursor}`)).status).toBe(400)
})

test("filters like Explore: a group, a member named on its own, OR within and AND across (ticket 13)", async ({
  request,
}) => {
  const ids = async (query: string) => (await ok(request, query)).items.map((i) => i.id)
  const offset = await ids("place=ghent&process=offset")
  expect(offset).toEqual(await ids("place=ghent&process=offset_sheetfed")) // only sheetfed is active
  expect(offset).toEqual(expect.arrayContaining([D(1), D(3)]))
  expect(await ids("place=ghent&process=offset&inHouse=1")).not.toContain(D(3))
  const either = await ids("place=ghent&process=offset&process=digital")
  expect(either.length).toBeGreaterThanOrEqual(offset.length)
  const both = await ids("place=ghent&process=digital&finishing=foil")
  expect(both.every((id) => either.includes(id))).toBe(true)
})

test("takes the box longitude first: Ghent's box has Ghent and no Liège; swapped, it is empty", async ({
  request,
}) => {
  const ghent = (await ok(request, "bbox=3.65,51.0,3.8,51.1")).items.map((i) => i.id)
  expect(ghent).toContain(D(1))
  expect(ghent).not.toContain(D(11))
  expect((await ok(request, "bbox=51.0,3.65,51.1,3.8")).items).toEqual([])
})

test("a box names the city-level listings it leaves out, per place (TEST-SEAMS S1)", async ({
  request,
}) => {
  type Outside = Answer & { cityLevelOutside?: { place: string; count: number }[] }
  const view = async (bbox: string) => (await ok(request, `bbox=${bbox}`)) as Outside
  // 30 km² around Ghent's reference point, under a quarter of its 156 km²: city-level D10 and hidden D14 stay out.
  const close = await view("3.686,51.029,3.764,51.079")
  expect(close.items.map((i) => i.id)).not.toContain(D(10))
  expect(close.cityLevelOutside).toEqual([{ place: "ghent", count: 2 }])
  expect((await view("3.674,51.022,3.776,51.086")).cityLevelOutside).toEqual([]) // 50 km²
  expect(await ok(request, "place=ghent")).not.toHaveProperty("cityLevelOutside")
})

test("with a box the box is the scope, as on Explore: a Ghent search in a view of Antwerp lists Antwerp", async ({
  request,
}) => {
  const answer = await ok(request, "place=ghent&bbox=4.35,51.18,4.45,51.26")
  expect(answer.items.map((i) => i.id)).toContain(D(12)) // about 50 km from Ghent, past its 15 km scope
  expect(answer).toMatchObject({ place: "ghent", radiusKm: null })
})

test("radiusKm compares the ranking distance: city-level D10 joins Brussels' search at its expected distance", async ({
  request,
}) => {
  const everywhere = await ok(request, "place=brussels&radiusKm=all")
  const d10 = everywhere.items.find((i) => i.id === D(10))!
  expect(d10.distanceKm).toBeGreaterThan(40)
  const short = Math.floor(d10.distanceKm!)
  const ids = async (km: number) =>
    (await ok(request, `place=brussels&radiusKm=${km}`)).items.map((i) => i.id)
  expect(await ids(short)).not.toContain(D(10))
  expect(await ids(short + 1)).toContain(D(10))
  // Without radiusKm, a place search reaches 15 km, as Explore does.
  expect((await ok(request, "place=ghent")).total).toBe(
    (await ok(request, "place=ghent&radiusKm=15")).total,
  )
})

// Ticket 64, gap test G6 (docs/05 T7, hand-off H3): the suggestion endpoint's caps, published names only, never cached.
test("suggest: at most four shops, nothing for 1 or 101 characters, no unpublished shop, never cached", async ({
  request,
}) => {
  const suggest = async (q: string) => {
    const response = await request.get(`/api/search/suggest?q=${encodeURIComponent(q)}`)
    expect(response.status(), q).toBe(200)
    expect(response.headers()["cache-control"], q).toBe("no-store")
    return ((await response.json()) as { suggestions: { kind: string; label: string }[] })
      .suggestions
  }
  const shops = (await suggest("Demo")).filter((s) => s.kind === "shop")
  expect(shops.length).toBeGreaterThan(0)
  expect(shops.length).toBeLessThanOrEqual(4)
  expect(await suggest("D")).toEqual([])
  expect(await suggest("D".repeat(101))).toEqual([])
  for (const name of [
    "Demo Suppressed 15",
    "Demo Archived 16",
    "Demo Draft 17",
    "Demo Merged 20",
  ]) {
    const labels = (await suggest(name)).map((s) => s.label).join(" | ")
    expect(labels, name).not.toContain(name)
  }
})
