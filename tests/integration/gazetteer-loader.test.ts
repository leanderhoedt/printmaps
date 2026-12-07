import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import pg from "pg"
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest"

import { LOADER_MARK } from "../../lib/gazetteer-source"
import { demoDataProblems, gazetteerCreditProblems } from "../../scripts/data-guard"
import {
  renderReport,
  rollbackLoad,
  runLoad,
  type Expected,
  type Rollback,
} from "../../scripts/gazetteer/load"
import { sha256, type Manifest } from "../../scripts/gazetteer/plan"
import { testDb } from "../support/db"

// Geo-expansion ticket 04 (ADR-0012 §3–§5, D-084 §5 "Loader requirements"): the gazetteer loader on the labelled
// fixture extract (tests/fixtures/gazetteer), against the local database, as the least-privileged gazetteer_loader
// role (migration 0052). Every test removes what it loaded (afterEach, as the migration owner).
const db = testDb()
const FIXTURE = "tests/fixtures/gazetteer"
const fixture = JSON.parse(readFileSync(`${FIXTURE}/manifest.json`, "utf8")) as Manifest
const COUNTRIES = ["BE", "NL", "LU"]
const taxonomy = new Map<string, string>() // the real taxonomy has no fixture name; collisions: tests/unit
let loader: pg.Client

beforeAll(async () => {
  if (!process.env.DATABASE_URL_LOADER) throw new Error("Set DATABASE_URL_LOADER (pnpm db:env).")
  loader = new pg.Client({ connectionString: process.env.DATABASE_URL_LOADER })
  await loader.connect()
})
afterEach(async () => {
  await db.asAdmin("delete from public.shops where slug like 'tap-gz-%'")
  await db.asAdmin(`delete from public.places where source_id in
                      (select id from public.sources where acquisition_method = 'gazetteer loader')`)
  await db.asAdmin(`delete from public.coverage_areas where source_id in
                      (select id from public.sources where acquisition_method = 'gazetteer loader')`)
  await db.asAdmin("delete from public.sources where acquisition_method = 'gazetteer loader'")
})
afterAll(async () => {
  await loader.end()
  await db.end()
})

const load = (
  apply: boolean,
  options: {
    manifest?: Manifest
    dir?: string
    countries?: string[]
    expected?: Expected
  } = {},
) =>
  runLoad(loader, {
    manifest: options.manifest ?? fixture,
    dir: options.dir ?? FIXTURE,
    countries: options.countries ?? COUNTRIES,
    apply,
    expected: options.expected,
    taxonomy,
    now: new Date("2026-11-30T12:00:00Z"),
  })

/** Every row a load could touch, as text, so two states compare exactly. */
const state = async () =>
  (
    await db.asAdmin<{ state: string }>(
      `select (select coalesce(string_agg(p::text, '|' order by p.id), '') from public.places p) ||
              (select coalesce(string_agg(c::text, '|' order by c.country), '') from public.coverage_areas c) ||
              (select coalesce(string_agg(s::text, '|' order by s.id), '') from public.sources s) ||
              (select coalesce(string_agg(n::text, '|' order by n.key, n.place_id), '') from public.place_names n)
              as state`,
    )
  )[0]!.state

/** A copy of the fixture extract whose `path` file `change` rewrites, with its checksum pinned again. */
function changedExtract(path: string, change: (text: string) => string) {
  const dir = mkdtempSync(join(tmpdir(), "gazetteer-"))
  cpSync(FIXTURE, dir, { recursive: true })
  const text = change(readFileSync(join(dir, path), "utf8"))
  writeFileSync(join(dir, path), text)
  const manifest = structuredClone(fixture)
  for (const s of Object.values(manifest.sources))
    for (const f of s.files) if (f.path === path) f.checksum = `sha256:${sha256(Buffer.from(text))}`
  return { dir, manifest, done: () => rmSync(dir, { recursive: true }) }
}

describe("a dry run", () => {
  it("writes nothing and reports each country: places, left out, border, postal codes, names, growth", async () => {
    const before = await state()
    const { report, rollback } = await load(false)
    expect(await state()).toBe(before)
    expect(rollback).toBeNull()
    expect(report.mode).toBe("dry run")
    expect(report.refused).toEqual([])
    const be = report.countries.BE!
    expect(be.polygon).toBe("kept") // migration 0002's Belgium stays as it is
    expect(be.insert).toEqual([
      "ghent-flemish-region-be (Ghent)", // the fixture gazetteer's `ghent` keeps its slug
      "mechelen (Mechelen)",
      "baarle-hertog (Baarle-Hertog)",
      "ixelles (Ixelles)",
      "mons (Mons)",
      "eupen (Eupen)",
      "kelmis (Kelmis)",
      "voeren (Voeren)",
    ])
    expect(be.plan.leftOut.map((l) => l.reason)).toEqual([
      "no land area for code 63048 in landarea/be-statbel.csv",
    ])
    // Every place loads: its country is the gazetteer's. Kelmis is within the tolerance; Baarle-Hertog's seat lies in
    // an enclave Natural Earth leaves out, so a shop there is listed at city level without a map point.
    expect(be.border).toEqual({
      inside: 6,
      near: [{ ref: "90063040", name: "Kelmis", metres: 821 }],
      beyond: [{ ref: "90013002", name: "Baarle-Hertog", metres: 3540 }],
      far: [],
    })
    // The seed's `ghent` has Ghent's label: the fixture manifest declares the new place distinct.
    expect(be.existing).toEqual([
      { ref: "2797657", name: "Ghent", place: "ghent", decision: "distinct" },
    ])
    expect(be.sameLabel).toEqual([
      { label: "Ghent, Flemish Region", places: ["ghent", "ghent-flemish-region-be"] },
    ])
    expect(be.aliasesAdded).toContainEqual({ place: "mons", names: ["Bergen"] })
    expect(report.countries.NL!.polygon).toBe("inserted")
    // Named by the municipality's official name (CBS's "Bergen (L.)"), so the two Bergens differ in name and URL.
    expect(report.countries.NL!.insert).toContain("bergen-l (Bergen (L.))")
    // CBS's official name; GeoNames' "The Hague" is found only through an alternate name, so the owner decides (the
    // fixture manifest's nameEn keeps the official name).
    expect(report.countries.NL!.insert).toContain("s-gravenhage ('s-Gravenhage)")
    expect(report.countries.LU!.plan.postalRefused).toEqual([
      { code: "L-999", reason: "does not fit LU's rule" },
    ])
    // Historic and colloquial names are aliases now: Néau (Eupen), Trecht (Utrecht), 's-Gravenhage (Den Haag).
    expect(report.growth.place_names_estimate).toBe((21 + 15 + 8) * 208)
  })

  it("refuses a country without its countries row, before any write", async () => {
    const manifest = structuredClone(fixture)
    manifest.countries.DE = manifest.countries.LU!
    const before = await state()
    const { report } = await load(true, { manifest, countries: ["LU", "DE"] })
    expect(report.refused).toEqual([
      "DE: no countries row; its wave ticket creates it (closed) before a load",
    ])
    expect(await state()).toBe(before)
  })
})

describe("before any write", () => {
  it("fails closed for a source without attribution or with an unreviewed licence", async () => {
    const manifest = structuredClone(fixture)
    manifest.sources.cbs!.attribution = ""
    manifest.sources.act!.license = "All rights reserved"
    const before = await state()
    await expect(load(true, { manifest })).rejects.toThrow(
      'The sources are not approved for loading:\n- source "cbs": no attribution\n- source "act": licence "All rights reserved" is not a reviewed licence',
    )
    expect(await state()).toBe(before)
  })

  it("fails for a changed checksum, and applies only files whose checksums are pinned", async () => {
    const manifest = structuredClone(fixture)
    manifest.sources.geonames!.files[0]!.checksum = `sha256:${"0".repeat(64)}`
    await expect(load(false, { manifest })).rejects.toThrow(/^Checksum changed: geonames\/BE\.txt/)
    manifest.sources.geonames!.files[0]!.checksum = null
    await expect(load(false, { manifest })).resolves.toBeDefined() // a dry run reports the checksum to pin
    await expect(load(true, { manifest })).rejects.toThrow("Pin every file's checksum")
  })

  // The production load applies the files its reviewed dry run downloaded: unpinned files are accepted only when the
  // dry run's report lists every file of the load with its sha256 (--expect-checksums; docs/GAZETTEER.md).
  describe("--expect-checksums, for files the manifest does not pin", () => {
    const unpinned = structuredClone(fixture)
    for (const s of Object.values(unpinned.sources)) for (const f of s.files) f.checksum = null
    const reviewed = async () =>
      (await load(false, { manifest: unpinned })).report.files.map(({ path, sha256 }) => ({
        path,
        sha256,
      }))

    it("applies when every file is listed and matches, and shows the files as expected", async () => {
      await expect(load(true, { manifest: unpinned })).rejects.toThrow("Pin every file's checksum")
      const { report, rollback } = await load(true, {
        manifest: unpinned,
        expected: await reviewed(),
      })
      expect(report.mode).toBe("applied")
      expect(report.refused).toEqual([])
      expect(new Set(report.files.map((f) => f.state))).toEqual(new Set(["expected"]))
      expect(rollback?.inserted.length).toBeGreaterThan(0)
    })

    it("refuses a file whose bytes differ from the listed sha256, writing nothing", async () => {
      const expected = (await reviewed()).map((e, i) =>
        i === 0 ? { ...e, sha256: "0".repeat(64) } : e,
      )
      const before = await state()
      await expect(load(true, { manifest: unpinned, expected })).rejects.toThrow(
        /^Checksum changed: geonames\/BE\.txt/,
      )
      expect(await state()).toBe(before)
    })

    it("refuses a file the report does not list, writing nothing", async () => {
      const expected = (await reviewed()).slice(1)
      const before = await state()
      await expect(load(true, { manifest: unpinned, expected })).rejects.toThrow(
        "not listed: geonames/BE.txt",
      )
      expect(await state()).toBe(before)
    })

    it("refuses a listed file the load does not use, writing nothing", async () => {
      const expected = [...(await reviewed()), { path: "geonames/DE.txt", sha256: "1".repeat(64) }]
      const before = await state()
      await expect(load(true, { manifest: unpinned, expected })).rejects.toThrow(
        "listed but not used by this load: geonames/DE.txt",
      )
      expect(await state()).toBe(before)
    })

    it("leaves the pins of pinned files in force", async () => {
      const manifest = structuredClone(unpinned)
      manifest.sources.naturalEarth!.files[0]!.checksum = `sha256:${"0".repeat(64)}`
      await expect(load(true, { manifest, expected: await reviewed() })).rejects.toThrow(
        /^Checksum changed: naturalearth\//,
      )
    })
  })

  it("refuses any role but the loader's", async () => {
    const admin = await db.pools.admin.connect()
    try {
      await expect(
        runLoad(admin, {
          manifest: fixture,
          dir: FIXTURE,
          countries: COUNTRIES,
          apply: true,
          taxonomy,
        }),
      ).rejects.toThrow("Connect as gazetteer_loader (DATABASE_URL_LOADER), not as postgres.")
    } finally {
      admin.release()
    }
  })
})

describe("apply", () => {
  it("loads in one transaction, through the database's own checks, as the loader", async () => {
    const { report, rollback } = await load(true)
    expect(report.mode).toBe("applied")
    const places = await db.asAdmin<Record<string, unknown>>(
      `select p.slug, p.country, p.source_ref, p.name_en, p.name_nl, p.official_names, p.region, p.region_code,
              p.province, p.postal_codes, p.population, p.land_area_km2, s.name as source
       from public.places p join public.sources s on s.id = p.source_id
       where s.acquisition_method = 'gazetteer loader' order by p.slug`,
    )
    expect(places).toHaveLength(18)
    expect(places.find((p) => p.slug === "luxembourg")).toEqual({
      slug: "luxembourg",
      country: "LU",
      source_ref: "2960317",
      name_en: "Luxembourg",
      name_nl: null,
      official_names: { lb: "Lëtzebuerg" }, // ACT's COMMUNE is French; German and Luxembourgish from GeoNames
      region: "Luxembourg",
      region_code: "LU",
      province: null,
      postal_codes: ["1009", "1010"],
      population: 132780,
      land_area_km2: 51.737, // ACT: 51,736,603 m²
      source: "Fixture GeoNames extract (labelled, local only)",
    })
    // The search reads the new places by index: their names, aliases and official names are in place_names.
    const [hit] = await db.asPublic<{ slug: string }>(
      "select slug from public.lookup_places(array['Fourons']) where match = 'name'",
    )
    expect(hit?.slug).toBe("voeren")
    expect(rollback?.coverage.sort()).toEqual(["LU", "NL"])
  })

  it("a row the database refuses fails the whole load and commits nothing", async () => {
    // A NUL inside a name (a damaged file): only Postgres catches it, after the sources rows and NL's polygon.
    const broken = changedExtract("geonames/alternatenames/NL.txt", (text) =>
      text.replace("\tnl\tTrecht\t", "\tnl\tTr\u0000echt\t"),
    )
    try {
      const before = await state()
      await expect(load(true, broken)).rejects.toThrow(/unsupported Unicode escape sequence/)
      expect(await state()).toBe(before) // no sources row, no polygon, no place
    } finally {
      broken.done()
    }
  })

  it("a second identical load changes nothing", async () => {
    await load(true)
    const after = await state()
    const { report, rollback } = await load(true)
    expect(await state()).toBe(after)
    expect(report.sources.every((s) => s.row === "reused")).toBe(true)
    for (const c of Object.values(report.countries)) {
      expect(c.insert).toEqual([])
      expect(c.update).toEqual([])
    }
    expect(report.countries.BE!.unchanged).toBe(8)
    expect(rollback).toEqual({
      ...rollback,
      sources: [],
      sourcesUpdated: [],
      coverage: [],
      inserted: [],
      updated: [],
    })
  })

  it("a renamed place keeps its slug, its URL and its shops", async () => {
    await load(true)
    await db.asAdmin(
      `insert into public.shops (slug, name, place_id, location_precision, is_demo)
       select 'tap-gz-mechelen', 'Demo Mechelen print', id, 'city', true from public.places where slug = 'mechelen'`,
    )
    const renamed = changedExtract("geonames/alternatenames/BE.txt", (text) =>
      text.replace("\ten\tMechelen\t", "\ten\tMechelen-on-Dyle\t"),
    )
    try {
      const { report } = await load(true, renamed)
      expect(report.countries.BE!.update).toEqual(["mechelen (Mechelen-on-Dyle)"])
      const [place] = await db.asAdmin<{ slug: string; name_en: string; shops: number }>(
        `select p.slug, p.name_en, (select count(*) from public.shops s where s.place_id = p.id) as shops
         from public.places p where p.source_ref = '90012025'`,
      )
      expect(place).toEqual({ slug: "mechelen", name_en: "Mechelen-on-Dyle", shops: 1 })
    } finally {
      renamed.done()
    }
  })

  it("never deletes or reassigns a place a shop references", async () => {
    const first = (await load(true)).rollback!
    await db.asAdmin(
      `insert into public.shops (slug, name, place_id, location_precision, is_demo)
       select 'tap-gz-mons', 'Demo Mons print', id, 'city', true from public.places where slug = 'mons'`,
    )
    // An extract without Mons: the place stays, listed as not in the extract.
    const without = changedExtract("geonames/BE.txt", (text) =>
      text
        .split("\n")
        .filter((line) => !line.includes("\t53053\t"))
        .join("\n"),
    )
    try {
      const { report } = await load(true, without)
      expect(report.countries.BE!.notInExtract).toEqual(["mons (Mons)"])
      expect(
        await db.asAdmin("select slug, country from public.places where slug = 'mons'"),
      ).toEqual([{ slug: "mons", country: "BE" }])
      // Rolling back the load that inserted Mons is refused while a shop uses it, and changes nothing.
      const before = await state()
      await expect(rollbackLoad(loader, first)).rejects.toThrow(
        "A place this load inserted is referenced now (a shop or nomination uses it): nothing was rolled back.",
      )
      expect(await state()).toBe(before)
    } finally {
      without.done()
    }
  })
})

describe("rollback", () => {
  it("restores the state before each load, newest first", async () => {
    const empty = await state()
    const first = (await load(true)).rollback!
    const afterFirst = await state()
    const renamed = changedExtract("geonames/alternatenames/BE.txt", (text) =>
      text.replace("\tfr\tMalines\t", "\tfr\tMalines-sur-Dyle\t"),
    )
    let second: Rollback
    try {
      second = (await load(true, renamed)).rollback!
    } finally {
      renamed.done()
    }
    expect(second.updated.map((u) => u.after.slug)).toEqual(["mechelen"])
    // The first load's rows changed since, so its rollback waits for the second's.
    await expect(rollbackLoad(loader, first)).rejects.toThrow("changed after this load (mechelen)")
    await rollbackLoad(loader, second)
    expect(await state()).toBe(afterFirst)
    await rollbackLoad(loader, first)
    expect(await state()).toBe(empty)
  })
})

describe("matching and duplicates", () => {
  it("matches places by (source_id, source_ref): a renamed source cannot duplicate them", async () => {
    await load(true)
    const manifest = structuredClone(fixture)
    manifest.sources.geonames!.name = "Fixture GeoNames extract, renamed"
    const before = await state()
    const { report } = await load(true, { manifest })
    expect(report.refused).toContain(
      'LU: source_ref 2960317 is already the place "luxembourg" of the loader\'s source "Fixture GeoNames extract (labelled, local only)"; a renamed source would duplicate it',
    )
    expect(await state()).toBe(before)
  })

  it("refuses to apply a new place with an existing place's label until the manifest decides, and lists it", async () => {
    const manifest = structuredClone(fixture)
    delete manifest.countries.BE!.existingPlaces
    const dry = await load(false, { manifest })
    expect(dry.report.refused).toEqual([])
    expect(dry.report.countries.BE!.existing).toEqual([
      { ref: "2797657", name: "Ghent", place: "ghent", decision: "unmapped" },
    ])
    const before = await state()
    const { report } = await load(true, { manifest })
    expect(report.refused).toEqual([
      'BE: Ghent (2797657) has the label of the existing place "ghent"; say in the manifest\'s existingPlaces whether to use it or load a distinct place',
    ])
    expect(await state()).toBe(before)
  })

  it("refuses to apply while an English name has no decision in the manifest, and lists it", async () => {
    const manifest = structuredClone(fixture)
    delete manifest.countries.NL!.nameEn
    const dry = await load(false, { manifest })
    expect(dry.report.refused).toEqual([])
    expect(dry.report.countries.NL!.plan.englishCandidates).toEqual([
      {
        ref: "90000518",
        name_en: "'s-Gravenhage",
        candidate: "The Hague",
        status: "decision needed",
      },
    ])
    expect(renderReport(dry.report)).toContain(
      `"The Hague" for 's-Gravenhage (90000518): decision needed`,
    )
    const before = await state()
    const { report } = await load(true, { manifest })
    expect(report.refused).toEqual([
      `NL: 's-Gravenhage (90000518) has English names without a decision ("The Hague"); record in the manifest's nameEn the English name, or the local name to reject them`,
    ])
    expect(await state()).toBe(before)
  })

  it("loads no duplicate where the manifest says an existing place stands for it", async () => {
    const manifest = structuredClone(fixture)
    manifest.countries.BE!.existingPlaces = { "2797657": { use: "ghent" } }
    const { report } = await load(true, { manifest })
    expect(report.countries.BE!.existing).toEqual([
      { ref: "2797657", name: "Ghent", place: "ghent", decision: "use" },
    ])
    expect(report.countries.BE!.insert).not.toContain("ghent-flemish-region-be (Ghent)")
    expect(await db.asAdmin("select slug from public.places where source_ref = '2797657'")).toEqual(
      [],
    )
  })

  it("keeps a postal code the source dropped, and lists it for review", async () => {
    await load(true)
    const dropped = changedExtract("geonames/zip/BE.txt", (text) =>
      text
        .split("\n")
        .filter((line) => !line.startsWith("BE\t9052\t"))
        .join("\n"),
    )
    try {
      const { report } = await load(true, dropped)
      expect(report.countries.BE!.postalDropped).toEqual([
        { place: "ghent-flemish-region-be", codes: ["9052"] },
      ])
      const [ghent] = await db.asAdmin<{ postal_codes: string[] }>(
        "select postal_codes from public.places where slug = 'ghent-flemish-region-be'",
      )
      expect(ghent?.postal_codes).toContain("9052")
    } finally {
      dropped.done()
    }
  })
})

describe("the loader's own rows", () => {
  it("uses the mark of lib/gazetteer-source.ts, which no other writer may use", async () => {
    const policies = await db.asAdmin<{ qual: string }>(
      "select coalesce(qual, with_check) as qual from pg_policies where 'gazetteer_loader' = any(roles) and policyname <> 'loader reads places' and policyname <> 'loader reads coverage' and policyname <> 'loader reads country rules'",
    )
    expect(policies).toHaveLength(4)
    for (const p of policies) expect(p.qual).toContain(`'${LOADER_MARK}'::text`)
    await expect(
      db.asAdmin(
        "insert into public.sources (source_type, name, license, attribution, acquisition_method) values ('other', 'Tap', 'CC BY 4.0', 'Tap', $1)",
        [LOADER_MARK],
      ),
    ).rejects.toThrow(
      'The acquisition method "gazetteer loader" is reserved for the gazetteer loader.',
    )
  })

  it("marks a fixture extract's rows, so the data guard reports its places as fixture data", async () => {
    await load(true)
    expect(await demoDataProblems(db.pools.admin)).toContain('fixture place "mons"')
  })

  it("fails the data guard while a loaded source is not credited on the methodology page (ticket 05's words)", async () => {
    await loader.query("begin")
    try {
      const {
        rows: [source],
      } = await loader.query<{ id: string }>(
        `insert into public.sources (source_type, name, license, attribution, version, acquisition_method)
         values ('other', 'GeoNames', 'CC BY 4.0', 'GeoNames (geonames.org), CC BY 4.0; changed: selected', 'tap', $1)
         returning id`,
        [LOADER_MARK],
      )
      await loader.query(
        `insert into public.places (slug, country, source_ref, source_id, name_en, name_nl, municipality,
                                    reference_point, land_area_km2)
         values ('tap-gz-credit', 'BE', '990009', $1, 'Tapcredit', 'Tapcredit', 'Tapcredit', 'SRID=4326;POINT(4 51)', 1)`,
        [source!.id],
      )
      // A bare name is not the credit: the attribution, with its change note, word for word.
      expect(
        await gazetteerCreditProblems(loader, "Base map: Natural Earth. Places: GeoNames."),
      ).toEqual([
        'source "GeoNames": its attribution is not on content/pages/methodology.md: "GeoNames (geonames.org), CC BY 4.0; changed: selected"',
      ])
      expect(
        await gazetteerCreditProblems(
          loader,
          "Places: GeoNames (geonames.org),\nCC BY 4.0; changed: selected.",
        ),
      ).toEqual([])
      await loader.query(
        "update public.sources set attribution = 'GeoNames, CC BY 4.0' where id = $1",
        [source!.id],
      )
      expect(await gazetteerCreditProblems(loader, "GeoNames, CC BY 4.0")).toEqual([
        'source "GeoNames": its attribution does not say the data was changed',
      ])
    } finally {
      await loader.query("rollback")
    }
  })
})

describe("far from the border, and rollback of polygons", () => {
  it("lists a place more than 25 km outside its polygon, and applies it only once the manifest acknowledges it", async () => {
    // Eupen's seat moved 36.8 km into Germany: a wrong point or country, never silently permitted (owner §4).
    const far = changedExtract("geonames/BE.txt", (text) =>
      text.replace("\t50.6304\t6.0361\t", "\t50.6304\t6.8\t"),
    )
    try {
      const dry = await load(false, far)
      expect(dry.report.refused).toEqual([])
      expect(dry.report.countries.BE!.border.far).toEqual([
        { ref: "90063023", name: "Eupen", metres: 36786, acknowledged: false },
      ])
      const before = await state()
      const refused = await load(true, far)
      expect(refused.report.refused).toEqual([
        "BE: Eupen (90063023) lies 36.8 km outside BE's polygon; acknowledge it in the manifest's beyondBorder with the reviewed reason, or correct the source",
      ])
      expect(await state()).toBe(before)
      far.manifest.countries.BE!.beyondBorder = { "90063023": "Test: reviewed and kept on purpose" }
      const applied = await load(true, far)
      expect(applied.report.countries.BE!.border.far).toEqual([
        { ref: "90063023", name: "Eupen", metres: 36786, acknowledged: true },
      ])
      expect(applied.report.countries.BE!.insert).toContain("eupen (Eupen)")
    } finally {
      far.done()
    }
  })

  it("removes the polygon a load added when that load reused an existing Natural Earth sources row", async () => {
    await load(true, { countries: ["BE"] }) // records the Natural Earth row; Belgium keeps its polygon
    const before = await state()
    const { report, rollback: lu } = await load(true, { countries: ["LU"] })
    expect(report.sources.find((r) => r.key === "naturalEarth")?.row).toBe("reused")
    expect(lu!.coverage).toEqual(["LU"]) // added under the reused row, which the rollback does not delete
    await rollbackLoad(loader, lu!)
    expect(await state()).toBe(before)
  })
})
