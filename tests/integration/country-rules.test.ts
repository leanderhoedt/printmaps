import pg from "pg"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { previewImport, type ImportContext, type Preview } from "../../lib/imports/preview"
import { changeStatus, listingWarnings } from "../../lib/listings"
import { decideReport } from "../../lib/reports"
import { STAGING_TEST_SOURCE } from "../../lib/staging-test"
import {
  FIXTURE_GAZETTEER_SOURCE,
  syntheticShops,
  testPublications,
} from "../../scripts/data-guard"
import { migrate } from "../../scripts/db"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffAccount } from "../support/staff-session"

// Geo-expansion ticket 01 (ADR-0012 §4–§6, D-084 §4 and §6): each country's row in `countries` decides how a shop's
// postal code is checked (`place`, `review`, `format`, `none`), and a point outside its country's polygon but within the
// 2 km tolerance is accepted only with a warning the editor sees at the decision (the import preview, the correction
// review). BE, NL and LU keep today's behaviour (tests/integration/gazetteer.test.ts, unchanged). The fixture countries
// XR, XF and XN (user-assigned codes, never a real country) and every row here are deleted at the end.
const db = testDb()
const app = db.pools.app
const PREFIX = runPrefix("geo01")
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const GHENT = "a0000000-0000-4000-8000-000000000001"
const point = (lng: number, lat: number) => `SRID=4326;POINT(${lng} ${lat})`
const WATTRELOS = point(3.216, 50.701) // France, 0.6 km over the generalised BE line
const D01 = point(3.731, 51.0555) // inside Ghent
let editor: Awaited<ReturnType<typeof staffAccount>>

const write = async (sql: string, values: unknown[] = []) => {
  try {
    return { error: null, rows: (await db.pools.admin.query(sql, values)).rows }
  } catch (e) {
    const { code, message } = e as { code: string; message: string }
    return { error: { code, message }, rows: null }
  }
}
const shop = (slug: string, place: string, postal: string | null, location: string | null = null) =>
  write(
    `insert into public.shops (slug, name, place_id, postal_code, location, location_precision, is_demo)
     values ($1, $1, (select id from public.places where slug = $2), $3, $4, 'exact', true)
     returning postal_code`,
    [`tap-geo01-${slug}`, place, postal, location],
  )

beforeAll(async () => {
  editor = await staffAccount(db, PREFIX)
  await db.asAdmin(
    `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
     values ('XR', 'Reviewland', 'review', '^[0-9]{4}$', '999', '{place}, {postal} · {country}'),
            ('XF', 'Formatland', 'format', '^[0-9]{4}$', '998', '{place}, {postal} · {country}'),
            ('XN', 'Nocodeland', 'none', null, '997', '{place} · {country}')`,
  )
  await db.asAdmin(
    `insert into public.places (slug, country, municipality, name_en, name_nl, postal_codes, reference_point,
                                land_area_km2, source_id)
     values ('tap-geo01-xr', 'XR', 'Revtown', 'Revtown', 'Revtown', '{1234}', $1, 10, $4),
            ('tap-geo01-xf', 'XF', 'Formtown', 'Formtown', 'Formtown', '{}', $2, 10, $4),
            ('tap-geo01-xn', 'XN', 'Nocodetown', 'Nocodetown', 'Nocodetown', '{}', $3, 10, $4),
            ('tap-geo01-lu', 'LU', 'Luxembourg', 'Luxembourg', 'Luxembourg', '{1009,1010}', $3, 51, $4)`,
    [point(-30, 10), point(-31, 10), point(-32, 10), FIXTURE_SOURCE],
  )
})
afterAll(async () => {
  await db.asAdmin(
    "delete from public.reports where shop_id in (select id from public.shops where slug like 'tap-geo01-%')",
  )
  await db.asAdmin(
    "delete from public.shop_revisions where shop_id in (select id from public.shops where slug like 'tap-geo01-%')",
  )
  await db.asAdmin("delete from public.shops where slug like 'tap-geo01-%'")
  await db.asAdmin("delete from public.places where slug like 'tap-geo01-%'")
  await db.asAdmin("delete from public.countries where code in ('XR', 'XF', 'XN')")
  await removeStaffAccounts(db)
  await db.end()
})

describe("the country rows", () => {
  it("hold BE, NL and LU with today's postal behaviour, readable by the public role", async () => {
    const rows = await db.asPublic(
      `select code, name_en, postal_check, postal_pattern, postal_key, postal_display, calling_code, trunk_prefix,
              distance_unit
       from public.countries where code in ('BE', 'NL', 'LU') order by code`,
    )
    expect(rows).toEqual([
      {
        code: "BE",
        name_en: "Belgium",
        postal_check: "place",
        postal_pattern: "^[0-9]{4}$",
        postal_key: null,
        postal_display: null,
        calling_code: "32",
        trunk_prefix: "0",
        distance_unit: "km",
      },
      {
        code: "LU",
        name_en: "Luxembourg",
        postal_check: "place",
        postal_pattern: "^[0-9]{4}$",
        postal_key: null,
        postal_display: null,
        calling_code: "352",
        trunk_prefix: null,
        distance_unit: "km",
      },
      {
        code: "NL",
        name_en: "Netherlands",
        postal_check: "place",
        postal_pattern: "^([0-9]{4})([A-Z]{2})$",
        postal_key: "^[0-9]{4}",
        postal_display: "\\1 \\2",
        calling_code: "31",
        trunk_prefix: "0",
        distance_unit: "km",
      },
    ])
  })

  it("are created closed: no row can be inserted with another publication", async () => {
    const { error } = await write(
      `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format,
                                     publication)
       values ('XP', 'Openland', 'format', '^[0-9]{4}$', '996', '{place}', 'public')`,
    )
    expect(error?.code).toBe("23514")
    expect(error?.message).toMatch(/created closed/)
  })
})

describe("postal rules (ADR-0012 §6)", () => {
  it("place (LU, as today): 1009 is accepted and stored; L-1009 and a code of another place are refused", async () => {
    expect(await shop("lu-ok", "tap-geo01-lu", " 1009")).toMatchObject({
      rows: [{ postal_code: "1009" }],
    })
    expect((await shop("lu-prefix", "tap-geo01-lu", "L-1009")).error?.message).toBe(
      "Postal code L-1009 is not in Luxembourg.",
    )
    expect((await shop("lu-other", "tap-geo01-lu", "2000")).error?.message).toBe(
      "Postal code 2000 is not in Luxembourg.",
    )
  })

  it("review: a valid code the gazetteer does not confirm is accepted; a clearly invalid one is refused", async () => {
    expect(await shop("xr-known", "tap-geo01-xr", "1234")).toMatchObject({ error: null })
    expect(await shop("xr-unconfirmed", "tap-geo01-xr", "5678")).toMatchObject({
      rows: [{ postal_code: "5678" }],
    })
    const { error } = await shop("xr-invalid", "tap-geo01-xr", "12AB")
    expect(error?.code).toBe("23514")
    expect(error?.message).toBe("Postal code 12AB is not a postal code of Reviewland.")
  })

  it("format: the format only; none: every code is refused, naming the country", async () => {
    expect(await shop("xf-any", "tap-geo01-xf", "5678")).toMatchObject({ error: null })
    expect((await shop("xf-invalid", "tap-geo01-xf", "ABCD")).error?.message).toBe(
      "Postal code ABCD is not a postal code of Formatland.",
    )
    const none = await shop("xn-code", "tap-geo01-xn", "1234")
    expect(none.error?.code).toBe("23514")
    expect(none.error?.message).toBe("Nocodeland has no postal codes, so a shop there has none.")
    expect(await shop("xn-empty", "tap-geo01-xn", null)).toMatchObject({ error: null })
  })
})

describe("the warnings the editor sees at the decision", () => {
  const HEADER = "name,place,postal_code,website,email,phone,description,lat,lng,capabilities\n"
  const preview = async (rows: string) => {
    const places = await db.asPublic<ImportContext["places"][number]>(
      "select id, slug, country, name_en, name_nl, name_fr, name_de, aliases, postal_codes from public.places",
    )
    const context: ImportContext = { places, terms: new Map() }
    const answer = await previewImport(
      app,
      editor,
      new TextEncoder().encode(HEADER + rows),
      () => null,
      context,
    )
    return answer as Preview
  }

  it("import preview: an unconfirmed code (review) and a point within the border tolerance are warnings, not problems", async () => {
    const p = await preview(
      "Geo One,tap-geo01-xr,5678,,,,,,,\n" +
        "Geo Two,tap-geo01-xr,1234,,,,,,,\n" +
        "Geo Three,ghent,9000,,,,,50.701,3.216,\n" +
        "Geo Four,ghent,9000,,,,,51.0555,3.731,\n" +
        "Geo Five,tap-geo01-xn,1234,,,,,,,\n" +
        "Geo Six,tap-geo01-xf,ABCD,,,,,,,\n",
    )
    expect(
      p.rows.map((r) => [r.n, r.problems.map((x) => x.code), r.warnings.map((w) => w.code)]),
    ).toEqual([
      [2, [], ["postal_unconfirmed"]],
      [3, [], []],
      [4, [], ["near_border"]],
      [5, [], []],
      [6, ["postal_none"], []],
      [7, ["postal_format"], []],
    ])
    expect(p.rows[0]!.warnings[0]!.params).toMatchObject({ value: "5678", place: "Revtown" })
    expect(p.rows[2]!.warnings[0]!.params).toMatchObject({ country: "Belgium" })
  })

  it("correction review: an unconfirmed postal code is shown as a warning, and approving it applies it", async () => {
    const { rows } = await shop("xr-corrected", "tap-geo01-xr", "1234")
    expect(rows).not.toBeNull()
    const [listing] = await db.asAdmin<{ id: string }>(
      "select id from public.shops where slug = 'tap-geo01-xr-corrected'",
    )
    expect(await listingWarnings(app, editor, listing!.id, "5678")).toEqual(["postal_unconfirmed"])
    expect(await listingWarnings(app, editor, listing!.id, "1234")).toEqual([])
    const [report] = await db.asAdmin<{ id: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value)
       values ($1, 'correction', 'postal_code', '5678') returning id`,
      [listing!.id],
    )
    expect(
      await decideReport(
        app,
        editor,
        report!.id,
        "approved",
        "Checked on the shop's own website",
        "",
      ),
    ).toMatchObject({ outcome: "done", changed: true })
    // Applied: the listing itself now carries the warning wherever an editor looks at it again.
    expect(await listingWarnings(app, editor, listing!.id)).toEqual(["postal_unconfirmed"])
  })

  it("the listing keeps its border warning: shown where it is published, and a publication despite it is recorded", async () => {
    // A labelled draft at Wattrelos, as an import would create it (BE is `test` locally, and the listing is a demo).
    const { error } = await shop("border-draft", "ghent", "9000", WATTRELOS)
    expect(error).toBeNull()
    const [draft] = await db.asAdmin<{ id: string }>(
      "select id from public.shops where slug = 'tap-geo01-border-draft'",
    )
    expect(await listingWarnings(app, editor, draft!.id)).toEqual(["near_border"])
    expect(
      await changeStatus(app, editor, draft!.id, "draft", "Checked the address with the shop"),
    ).toBe("done")
    const [event] = await db.asAdmin<{ details: { warnings: string[] } }>(
      `select details from public.audit_events where action = 'listing.published_with_warnings'
       and details->>'shop' = $1`,
      [draft!.id],
    )
    expect(event!.details.warnings).toEqual(["near_border"])
    // A listing inside its country leaves no such record.
    const [inside] = await db.asAdmin<{ id: string }>(
      "select id from public.shops where slug = 'demo-draft-17'",
    )
    expect(await listingWarnings(app, editor, inside!.id)).toEqual([])
  })

  it("refuses anyone without a stepped-up staff session", async () => {
    const [s] = await db.asAdmin<{ id: string }>("select id from public.shops limit 1")
    expect(
      await listingWarnings(app, { userId: editor.userId, sessionToken: "nope" }, s!.id),
    ).toBeNull()
  })

  it("leaves the shop write itself unchanged: the border point and the unconfirmed code are accepted", async () => {
    expect(await shop("wattrelos", "ghent", "9000", WATTRELOS)).toMatchObject({ error: null })
    expect(await shop("inside", "ghent", "9000", D01)).toMatchObject({ error: null })
    expect(GHENT).toBeTruthy()
  })
})

describe("publication after migrations alone (ADR-0012 §2)", () => {
  it("a freshly migrated database has every country closed, set by no one", async () => {
    const admin = new URL(process.env.DATABASE_URL_ADMIN!)
    const scratch = new URL(admin.href)
    scratch.pathname = "/atlas_countries_test"
    const maintenance = async (sql: string) => {
      const url = new URL(admin.href)
      url.pathname = "/postgres"
      const client = new pg.Client({ connectionString: url.href })
      await client.connect()
      await client.query(sql).finally(() => client.end())
    }
    await maintenance("drop database if exists atlas_countries_test with (force)")
    await maintenance("create database atlas_countries_test")
    try {
      await migrate(scratch.href)
      const client = new pg.Client({ connectionString: scratch.href })
      await client.connect()
      try {
        const { rows } = await client.query(
          `select code, publication, publication_set_on from public.countries order by code`,
        )
        expect(rows).toEqual(
          ["BE", "LU", "NL"].map((code) => ({
            code,
            publication: "closed",
            publication_set_on: null,
          })),
        )
        expect(
          (
            await client.query(
              "select 1 from public.audit_events where action = 'country.publication_changed'",
            )
          ).rowCount,
        ).toBe(0)
        // Publishing a Ghent draft is refused: BE is closed (the demo's first step). A Ghent place, a draft and an
        // editor with a stepped-up session, as the migration owner makes them in this scratch database.
        const { rows: made } = await client.query<{ shop: string; editor: string; token: string }>(
          `with src as (
             insert into public.sources (source_type, name, license) values ('other', 'Scratch', 'Test') returning id
           ), place as (
             insert into public.places (slug, country, municipality, name_en, name_nl, reference_point,
                                        land_area_km2, source_id)
             select 'ghent', 'BE', 'Gent', 'Ghent', 'Gent', 'SRID=4326;POINT(3.725 51.054)', 156, id from src
             returning id
           ), listing as (
             insert into public.shops (slug, name, place_id, location_precision)
             select 'a-ghent-draft', 'A Ghent draft', id, 'city' from place returning id
           ), editor as (
             insert into auth."user" (email) values ('editor@scratch.example.test') returning id
           ), role as (
             insert into public.role_assignments (user_id, role, granted_by) select id, 'editor', 'test' from editor
           ), session as (
             insert into auth.session ("expiresAt", token, "userId")
             select now() + interval '1 day', 'scratch-token', id from editor returning id, "userId"
           ), factor as (
             insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
             select id, 'test-factor', now() from editor returning id, user_id
           ), step as (
             insert into public.staff_step_ups (session_id, user_id, factor_id)
             select s.id, s."userId", f.id from session s join factor f on f.user_id = s."userId"
           )
           select (select id from listing) as shop, (select id from editor) as editor, 'scratch-token' as token`,
        )
        const { rows: answer } = await client.query<{ outcome: string }>(
          "select public.change_listing_status($1, $2, $3, 'draft', 'published', 'Checked') as outcome",
          [made[0]!.editor, made[0]!.token, made[0]!.shop],
        )
        expect(answer[0]!.outcome).toBe("publication")
        expect(
          (
            await client.query(
              "select listing_status from public.shops where slug = 'a-ghent-draft'",
            )
          ).rows[0],
        ).toEqual({ listing_status: "draft" })
      } finally {
        await client.end()
      }
    } finally {
      await maintenance("drop database if exists atlas_countries_test with (force)")
    }
  }, 120_000)
})

describe("what the data guard reads (scripts/data-guard.ts)", () => {
  it("names the synthetic sources as the database does: the fixture gazetteer and the staging test data", async () => {
    const synthetic = async (source: string) =>
      (await db.asAdmin<{ s: boolean }>("select public.synthetic_source($1) as s", [source]))[0]!.s
    expect(await synthetic(FIXTURE_GAZETTEER_SOURCE)).toBe(true)
    expect(await synthetic(STAGING_TEST_SOURCE)).toBe(true)
    expect(await synthetic("f0000000-0000-4000-8000-0000000000a1")).toBe(false)
  })

  it("lists the countries set to test, and every shop on synthetic data, whatever its status", async () => {
    expect(await testPublications(db.pools.admin)).toEqual(
      expect.arrayContaining(['country "BE" is set to test']),
    )
    const shops = await syntheticShops(db.pools.admin)
    expect(shops).toContain('shop "demo-print-house-01" (published) on synthetic data')
    expect(shops).toContain('shop "demo-draft-17" (draft) on synthetic data')
  })
})
