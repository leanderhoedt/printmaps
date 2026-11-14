import { afterAll, describe, expect, it } from "vitest"

import { testDb } from "../support/db"

// Ticket 21 (FR-014, ADR-0005 §1, §4): where a profile's mini-map puts a listing, as the public role reads it
// (shop_marker, migration 0040): an exact listing at its published point, a city-level one at its town's reference
// point, never a stored point; a hidden, draft or suppressed listing nowhere.
const db = testDb()
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
afterAll(() => db.end())

const marker = async (id: string) =>
  db.asPublic<{ lng: number; lat: number }>("select lng, lat from public.shop_marker($1)", [id])

describe("shop_marker", () => {
  it("an exact listing: its published point (D01)", async () => {
    expect(await marker(D(1))).toEqual([{ lng: 3.731, lat: 51.0555 }])
  })
  it("a city-level listing: Ghent's reference point, never its stored point (D10)", async () => {
    const [ghent] = await db.asAdmin<{ lng: number; lat: number }>(
      `select extensions.st_x(reference_point::extensions.geometry) as lng,
              extensions.st_y(reference_point::extensions.geometry) as lat
       from public.places where slug = 'ghent'`,
    )
    expect(await marker(D(10))).toEqual([ghent])
    expect(ghent).not.toEqual({ lng: 3.726, lat: 51.05 }) // D10's stored point (db/seed.sql)
  })
  it("a suppressed (D15) or draft (D22) listing: no row", async () => {
    expect(await marker(D(15))).toEqual([])
    expect(await marker(D(22))).toEqual([])
  })
  it("a hidden location: no row", async () => {
    // In a transaction rolled back after: other tests never see this published listing.
    const client = await db.pools.admin.connect()
    try {
      await client.query("begin")
      const { rows } = await client.query<{ id: string }>(
        `insert into public.shops (slug, name, place_id, location, location_precision, listing_status, is_demo)
         select 'hidden-marker-test', 'Demo Hidden Marker', p.id,
                extensions.st_point(3.7181, 51.0489, 4326)::extensions.geography, 'hidden', 'published', true
         from public.places p where p.slug = 'ghent' returning id`,
      )
      const found = await client.query("select lng, lat from public.shop_marker($1)", [rows[0]!.id])
      expect(found.rows).toEqual([])
    } finally {
      await client.query("rollback")
      client.release()
    }
  })
})
