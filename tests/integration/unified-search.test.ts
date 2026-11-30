import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { parseApiQuery } from "../../lib/discovery/api-query"
import { facetOptionsOf } from "../../lib/discovery/facets"
import { parseQuery, searchFor, type FacetOptions } from "../../lib/discovery/query"
import { searchShops } from "../../lib/discovery/search"
import { withPlaces } from "../../lib/gazetteer"
import { readContentDir, syncTaxonomy } from "../../scripts/content-sync"
import type { Places } from "../../lib/places"
import { testDb } from "../support/db"

// Ticket 19 (FR-006 AM-16, FR-037, TEST-SEAMS S1) with explicit activation (ticket 06's note): screen printing and
// risograph wait for D-035 and their NL/FR aliases for review (Q6), so this file activates both, aliases reviewed, and
// puts the taxonomy back as the files say afterwards, and before, in case a run was killed (integration files run one
// at a time).
const db = testDb()
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const TERMS = ["screen_print", "risograph"]
const fromFiles = () => syncTaxonomy(db.pools.admin, readContentDir(), { demo: true })
let facets: FacetOptions

beforeAll(async () => {
  await fromFiles()
  await db.asAdmin(
    `update public.taxonomy_terms set active = true, reviewed_aliases = aliases_nl || aliases_fr
     where id = any($1)`,
    [TERMS],
  )
  const [terms, groups] = await Promise.all([
    db.asPublic<Parameters<typeof facetOptionsOf>[0][number]>(
      `select id, kind, label, group_id, reviewed_aliases from public.taxonomy_terms
       where active order by kind, sort, id`,
    ),
    db.asPublic<{ id: string; label: string }>("select id, label from public.taxonomy_groups"),
  ])
  facets = { ...facetOptionsOf(terms, groups), region: [] }
})
afterAll(async () => {
  await fromFiles()
  await db.end()
})

/** Reads as the server does: the places the parser asks for, from the database (lookup_places). */
const read = <T>(fn: (places: Places) => T) => withPlaces(db.pools.public, fn).then((r) => r.value)

const typed = async (q: string) => {
  const parsed = await read((places) => parseQuery({ q }, places, facets))
  const api = await read((places) => parseApiQuery(new URLSearchParams({ q }), places, facets))
  if (!("search" in api)) throw new Error(JSON.stringify(api.issues))
  const page = await searchShops(searchFor(parsed.query, facets))
  // The API reads the box's text the same way.
  expect((await searchShops(api.search)).shops.map((s) => s.id)).toEqual(
    page.shops.map((s) => s.id),
  )
  return { query: parsed.query, shops: page.shops }
}

describe("the search box with explicit activation (S1)", () => {
  it('"zeefdruk Antwerpen" is Antwerp with screen printing, and finds D12', async () => {
    const { query, shops } = await typed("zeefdruk Antwerpen")
    expect(query).toEqual({ place: "antwerp", process: ["screen_print"] })
    expect(shops.map((s) => s.id)).toContain(D(12))
    // The same as the filter link.
    const linked = await read((places) =>
      parseQuery({ place: "antwerp", process: "screen_print" }, places, facets),
    )
    expect((await searchShops(searchFor(linked.query, facets))).shops).toEqual(shops)
  })

  it('"Gand risograph" is Ghent with risograph, and finds D02', async () => {
    const { query, shops } = await typed("Gand risograph")
    expect(query).toEqual({ place: "ghent", process: ["risograph"] })
    expect(shops.map((s) => s.id)).toEqual([D(2)])
  })

  it("a match never changes what a capability says: the card's row is the profile's row", async () => {
    const { shops } = await typed("zeefdruk Antwerpen")
    const card = shops
      .find((s) => s.id === D(12))!
      .capabilities.find((c) => c.id === "screen_print")
    const [row] = await db.asPublic<{ provision: string; evidence_level: string }>(
      `select provision, evidence_level from public.public_shop_capabilities
       where shop_id = $1 and term_id = 'screen_print'`,
      [D(12)],
    )
    expect(card).toMatchObject({ provision: row!.provision, evidenceLevel: row!.evidence_level })
  })
})
