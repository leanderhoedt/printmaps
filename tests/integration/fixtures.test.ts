import { execFileSync } from "node:child_process"
import { afterAll, describe, expect, it } from "vitest"

import { isLocal } from "../../lib/demo-mode"
import {
  demoDataProblems,
  guardMode,
  osmCreditProblems,
  placeSourceProblems,
} from "../../scripts/data-guard"
import { testDb } from "../support/db"

// Ticket 06 (TEST-SEAMS §2, FR-049, FR-050): the labelled fixture set D01–D22 loads deterministically; public reads see
// only its published shops; and the data guard reports demo data, as it would in any database outside demo mode.
const db = testDb()
afterAll(() => db.end())
const D = (n: number) => `d0000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`
const NOT_PUBLIC = [15, 16, 17, 20, 22] // suppressed, archived, draft, merged (archived until ticket 31), NL draft

/** [lng, lat] of a point that Postgres returns as hex EWKB (little-endian, with an SRID). */
const point = (hex: string): [number, number] => {
  const bytes = Buffer.from(hex, "hex")
  return [bytes.readDoubleLE(9), bytes.readDoubleLE(17)]
}
const haversineKm = ([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]) => {
  const rad = Math.PI / 180
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}

describe("demo fixtures D01–D22", () => {
  it("load with fixed ids; every shop in the local database is labelled and is_demo", async () => {
    const all = await db.asAdmin<{ id: string; slug: string; name: string; is_demo: boolean }>(
      "select id, slug, name, is_demo from public.shops order by id",
    )
    const seeded = all.filter((s) => !s.slug.startsWith("tap-")) // rows other tests create and delete
    expect(seeded.filter((s) => s.id.startsWith("d0000000-")).map((s) => s.id)).toEqual(
      Array.from({ length: 22 }, (_, i) => D(i + 1)),
    )
    for (const shop of seeded) {
      expect(shop.name, shop.id).toMatch(/^Demo /)
      expect(shop.is_demo, shop.id).toBe(true)
    }
  })

  it("keep D18 and D19 on one point, D21 about 80 m from D01, and the Ghent shops in the S1 box, away from Liège", async () => {
    const data = await db.asAdmin<{ id: string; location: string; place_id: string }>(
      "select id, location, place_id from public.shops where location is not null",
    )
    const at = new Map(data.map((s) => [s.id, point(s.location)]))
    expect(at.get(D(18))).toEqual(at.get(D(19)))
    expect(haversineKm(at.get(D(1))!, at.get(D(21))!) * 1000).toBeCloseTo(80, -1)
    const inBox = ([lng, lat]: [number, number]) =>
      lng >= 3.65 && lng <= 3.8 && lat >= 51 && lat <= 51.1
    const ghent = data.filter((s) => s.place_id === "a0000000-0000-4000-8000-000000000001")
    for (const shop of ghent) expect(inBox(at.get(shop.id)!), shop.id).toBe(true)
    expect(inBox(at.get(D(11))!)).toBe(false) // Liège
  })

  it("place the Ghent shops so the exact-shop order from the reference point is D01 < D07 < D09 < D03, within 2.5 km", async () => {
    const [[ghent], shops] = await Promise.all([
      db.asAdmin<{ reference_point: string }>(
        "select reference_point from public.places where slug = 'ghent'",
      ),
      db.asAdmin<{ id: string; location: string }>(
        "select id, location from public.shops where id = any($1::uuid[])",
        [[D(1), D(7), D(9), D(3)]],
      ),
    ])
    const from = point(ghent!.reference_point)
    const km = new Map(shops.map((s) => [s.id, haversineKm(from, point(s.location))]))
    const order = [D(1), D(7), D(9), D(3)]
    expect([...order].sort((a, b) => km.get(a)! - km.get(b)!)).toEqual(order)
    expect(km.get(D(3))!).toBeLessThan(2.5)
  })

  it("show the public role only the published shops", async () => {
    const data = await db.asPublic<{ id: string }>("select id from public.public_shops order by id")
    const published = Array.from({ length: 22 }, (_, i) => i + 1).filter(
      (n) => !NOT_PUBLIC.includes(n),
    )
    expect(data.map((s) => s.id)).toEqual(published.map(D))
  })

  it("keep D22 (Netherlands) without a point, and D10 and D14 at city level", async () => {
    const data = await db.asAdmin<{
      location: string | null
      location_precision: string
      postal_code: string
    }>(
      `select id, location, location_precision, postal_code from public.shops
       where id = any($1::uuid[]) order by id`,
      [[D(10), D(14), D(22)]],
    )
    expect(data.map((s) => [s.location_precision, s.location === null])).toEqual([
      ["city", false],
      ["city", false],
      ["city", true],
    ])
    expect(data[2]!.postal_code).toBe("3011 AB")
  })

  it("are what the data guard reports: published demo shops and fixture places", async () => {
    const problems = await demoDataProblems(db.pools.admin)
    expect(problems).toContain('published demo shop "demo-print-house-01"')
    for (const slug of [
      "demo-draft-17",
      "demo-suppressed-15",
      "demo-archived-16",
      "demo-merged-20",
    ])
      expect(problems).not.toContain(`published demo shop "${slug}"`)
    expect(problems).toContain('fixture place "ghent"')
    expect(problems).toContain('fixture account "u-admin@fixtures.example.test"')
  })

  it("report positions from an OpenStreetMap source until the OSM credit is shown with them (owner 2026-11-18)", async () => {
    expect(await osmCreditProblems(db.pools.admin)).toEqual([]) // the fixtures hold no OSM data
    const client = await db.pools.admin.connect()
    try {
      await client.query("begin")
      const {
        rows: [osm],
      } = await client.query<{ id: string }>(
        `insert into public.sources (source_type, name, license, attribution)
         values ('osm', 'OpenStreetMap test extract', 'ODbL 1.0', '© OpenStreetMap contributors') returning id`,
      )
      await client.query("update public.places set source_id = $1 where slug = 'antwerp'", [
        osm!.id,
      ])
      // A shop's position comes from its import batch's source.
      const {
        rows: [batch],
      } = await client.query<{ id: string }>(
        `insert into public.import_batches (source_id, file_sha256, created_by)
         values ($1, repeat('0', 64), (select id from auth."user" limit 1)) returning id`,
        [osm!.id],
      )
      await client.query(
        "update public.shops set import_batch_id = $1 where slug in ('demo-print-house-01', 'demo-draft-17')",
        [batch!.id],
      )
      expect(await osmCreditProblems(client)).toEqual([
        'place "antwerp" comes from an OpenStreetMap source',
        'published shop "demo-print-house-01" comes from an OpenStreetMap source',
      ])
    } finally {
      await client.query("rollback")
      client.release()
    }
  })

  // Geo-expansion ticket 04 (ADR-0012 §3, D-084 §3): the guard fails for a place or polygon source without a licence
  // or an attribution, so no gazetteer row is shown without the credit its licence asks for.
  it("report a place or polygon source without a licence or attribution", async () => {
    expect(await placeSourceProblems(db.pools.admin)).toEqual([]) // every source the fixtures use has both
    const client = await db.pools.admin.connect()
    try {
      await client.query("begin")
      const { rows } = await client.query<{ id: string; name: string }>(
        `insert into public.sources (source_type, name, license, attribution)
         values ('other', 'Tap gazetteer without attribution', 'CC BY 4.0', null),
                ('other', 'Tap boundary without licence', ' ', 'Tap credit')
         returning id, name`,
      )
      const id = (name: string) => rows.find((r) => r.name === name)!.id
      await client.query("update public.places set source_id = $1 where slug = 'antwerp'", [
        id("Tap gazetteer without attribution"),
      ])
      await client.query("update public.coverage_areas set source_id = $1 where country = 'BE'", [
        id("Tap boundary without licence"),
      ])
      expect(await placeSourceProblems(client)).toEqual([
        'source "Tap boundary without licence" (1 polygon) has no licence',
        'source "Tap gazetteer without attribution" (1 place) has no attribution',
      ])
    } finally {
      await client.query("rollback")
      client.release()
    }
  })

  it("`pnpm data:guard` checks any database but the local demo, and fails with the list", () => {
    const local = {
      NEXT_PUBLIC_SITE_URL: "http://localhost:3000",
      DATABASE_URL_PUBLIC: "postgres://atlas_public:x@127.0.0.1:55432/atlas",
      DATABASE_URL_APP: "postgres://atlas_app:x@127.0.0.1:55432/atlas",
      DATABASE_URL_AUTH: "postgres://atlas_auth:x@127.0.0.1:55432/atlas",
      DATABASE_URL_ADMIN: "postgres://postgres:x@127.0.0.1:55432/atlas",
    }
    expect(guardMode({ ...local, DEMO_MODE: "true" })).toBe("skip")
    expect(guardMode({ ...local, DEMO_MODE: "false" })).toBe("check")
    // DEMO_MODE=true from .env.local does not skip the check for a deployment's site or a hosted database.
    expect(
      guardMode({ ...local, NEXT_PUBLIC_SITE_URL: "https://atlas.example", DEMO_MODE: "true" }),
    ).toBe("check")
    expect(
      guardMode({
        ...local,
        DATABASE_URL_ADMIN:
          "postgres://neondb_owner:x@ep-cool-name.eu-central-1.aws.neon.tech/atlas",
        DEMO_MODE: "true",
      }),
    ).toBe("check")
    const run = (env: Record<string, string>) => {
      try {
        return {
          code: 0,
          out: execFileSync("pnpm", ["-s", "data:guard"], {
            env: { ...process.env, ...env },
            encoding: "utf8",
            stdio: "pipe",
          }),
        }
      } catch (error) {
        const e = error as { status: number; stderr: string }
        return { code: e.status, out: e.stderr }
      }
    }
    // On the local stack the labelled demo skips the check; on a hosted development branch (ticket 88) it never does.
    expect(run({ DEMO_MODE: "true" })).toEqual(
      isLocal(process.env.DATABASE_URL_ADMIN)
        ? { code: 0, out: expect.stringContaining("Local demo") }
        : { code: 1, out: expect.stringContaining('published demo shop "demo-print-house-01"') },
    )
    const failed = run({ DEMO_MODE: "true", NEXT_PUBLIC_SITE_URL: "https://atlas.example" })
    expect(failed.code).toBe(1)
    expect(failed.out).toContain('published demo shop "demo-print-house-01"')
  })
})
