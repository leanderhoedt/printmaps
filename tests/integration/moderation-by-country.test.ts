import { createHash } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { staffReport, staffStaleQueue } from "../../lib/admin-report"
import { applyImport, type Applied } from "../../lib/imports/batches"
import {
  previewImport,
  readPlacedRows,
  type ImportContext,
  type Preview,
} from "../../lib/imports/preview"
import { autoMapping, parseCsv, type ImportSource } from "../../lib/imports/rows"
import { FakeTransport } from "../../lib/mail/transport"
import { submitNomination } from "../../lib/nominations"
import { staffRecordCountries } from "../../lib/record-countries"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffAccount } from "../support/staff-session"

// Geo-expansion ticket 08 (ADR-0012 §10, D-084 §9; FR-022, FR-034, FR-036, FR-038; migration 0055): editors work one
// country at a time. Labelled `mbc-` places this file adds and deletes: a Belgian Mons whose alias is Bergen, and a
// Dutch Bergen.
const db = testDb()
const app = db.pools.app
const run = runPrefix("g08")
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
type Session = Awaited<ReturnType<typeof staffAccount>>
let editor: Session, stranger: Session
let context: ImportContext
const made = { shops: [] as string[], submissions: [] as string[] }
const SOURCE: ImportSource = {
  name: `Demo country fixtures ${run}`,
  type: "other",
  url: null,
  licence: "Test fixtures",
  acquisition: "Written for the tests",
  captured: "2026-11-01",
  attribution: "Print Shop Atlas tests",
  allowedUse: "Labelled synthetic rows, written for these tests.",
}
const csv = (text: string) => new TextEncoder().encode(text)
const place = (slug: string) =>
  db
    .asAdmin<{ id: string }>("select id from public.places where slug = $1", [slug])
    .then((r) => r[0]!.id)

async function cleanup() {
  const batches = `select b.id from public.import_batches b join public.sources o on o.id = b.source_id
                   where o.name like 'Demo country fixtures %'`
  await db.asAdmin(`delete from public.shops where import_batch_id in (${batches})`)
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [made.shops])
  await db.asAdmin(`delete from public.import_batches where id in (${batches})`)
  await db.asAdmin("delete from public.sources where name like 'Demo country fixtures %'")
  await db.asAdmin("delete from public.submissions where id = any($1::uuid[])", [made.submissions])
  await db.asAdmin("delete from public.places where slug like 'mbc-%'")
}

beforeAll(async () => {
  await cleanup()
  for (const [slug, country, name, aliases] of [
    ["mbc-mons", "BE", "Mons", ["Bergen"]],
    ["mbc-bergen", "NL", "Bergen", []],
  ] as const)
    await db.asAdmin(
      `insert into public.places (slug, country, name_en, name_nl, aliases, municipality, reference_point,
                                  land_area_km2, source_id)
       values ($1, $2, $3, $3, $4, $3, 'SRID=4326;POINT(4.7 52.6)', 10, $5)`,
      [slug, country, name, aliases, FIXTURE_SOURCE],
    )
  editor = await staffAccount(db, run)
  stranger = await staffAccount(db, run, null, { stepUp: false })
  context = { publicDb: db.pools.public, terms: new Map() }
  for (const [suffix, slug] of [
    ["be", "ghent"],
    ["nl", "mbc-bergen"],
  ] as const) {
    const [shop] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values ($1, $2, $3, 'city', 'draft', true) returning id`,
      [`${run}-${suffix}`, `Demo Country ${run} ${suffix}`, await place(slug)],
    )
    made.shops.push(shop!.id)
    // A nomination waiting past its 14 days, so the stale queue lists it.
    const [row] = await db.asAdmin<{ id: string }>(
      `insert into public.submissions (shop_name, name_key, place_id, identification, created_at)
       values ($1, $2, $3, 'Labelled synthetic nomination', now() - interval '20 days') returning id`,
      [`Demo Country Nominee ${run} ${suffix}`, `demo-country-${run}-${suffix}`, await place(slug)],
    )
    made.submissions.push(row!.id)
  }
})

afterAll(async () => {
  await cleanup()
  await removeStaffAccounts(db)
  await db.end()
})

describe("importing with a country column", () => {
  const file = csv(
    `name,place,country\nDemo Country ${run} A,Bergen,NL\nDemo Country ${run} B,Bergen,\n`,
  )

  it("resolves Bergen to the Dutch place with country NL, and flags it without one", async () => {
    const preview = (await previewImport(app, editor, file, () => null, context)) as Preview
    expect(preview.rows[0]).toMatchObject({ problems: [], resolved: "Bergen, Netherlands" })
    expect(preview.rows[1]!.problems).toEqual([
      expect.objectContaining({
        code: "place_ambiguous",
        params: expect.objectContaining({
          places: expect.stringContaining("Bergen, Netherlands"),
        }),
      }),
    ])
    const records = parseCsv(new TextDecoder().decode(file))!
    const { rows } = await readPlacedRows(records, autoMapping(records[0]!), context)
    expect(rows.map((r) => r.place)).toEqual(["mbc-bergen", null])
  })

  const apply = async (captured: string) => {
    const bytes = csv(`name,place,country\nDemo Country ${run} Drafted,Bergen,Netherlands\n`)
    const preview = (await previewImport(app, editor, bytes, () => null, context)) as Preview
    return applyImport(
      app,
      editor,
      {
        bytes,
        fileSha256: createHash("sha256").update(bytes).digest("hex"),
        checkedAt: preview.checkedAt,
        checkedMapping: JSON.stringify(preview.mapping),
        chosen: () => null,
        source: { ...SOURCE, captured },
        decisions: {},
      },
      context,
    )
  }

  it("the database takes today at UTC+3, the latest in the rollout, and refuses a later date", async () => {
    const [day] = await db.asAdmin<{ today: string; later: string }>(
      `select to_char((now() at time zone 'UTC') + interval '3 hours', 'YYYY-MM-DD') as today,
              to_char((now() at time zone 'UTC') + interval '27 hours', 'YYYY-MM-DD') as later`,
    )
    await expect(apply(day!.later)).rejects.toMatchObject({ code: "22023" })
    const done = (await apply(day!.today)) as Applied
    expect(done).toMatchObject({ created: 1 })
    const [shop] = await db.asAdmin<{ slug: string }>(
      `select p.slug from public.shops s join public.places p on p.id = s.place_id where s.import_batch_id = $1`,
      [done.batch],
    )
    expect(shop).toEqual({ slug: "mbc-bergen" })
  })
})

// Review of ticket 08: 21 Belgian places start the same way and are far more populous than the one Dutch one, so a
// start-of-name search over every country (its first 20) never reaches it. Labelled `mbc-zzqx-` places.
describe("a start of a name in a named country", () => {
  beforeAll(async () => {
    await db.asAdmin(
      `insert into public.places (slug, country, name_en, name_nl, municipality, population, reference_point,
                                  land_area_km2, source_id)
       select 'mbc-zzqx-' || n, 'BE', 'Zzqxford ' || n, 'Zzqxford ' || n, 'Zzqxford ' || n, 100000 + n,
              'SRID=4326;POINT(4 51)'::extensions.geography, 10, $1::uuid
       from generate_series(1, 21) n
       union all
       select 'mbc-zzqx-nl', 'NL', 'Zzqxdam', 'Zzqxdam', 'Zzqxdam', 5, 'SRID=4326;POINT(4.7 52.6)'::extensions.geography, 10, $1::uuid`,
      [FIXTURE_SOURCE],
    )
  })

  it("an import row with that country is offered the place there", async () => {
    const file = csv(`name,place,country\nDemo Country ${run} Z,Zzqx,NL\n`)
    const preview = (await previewImport(app, editor, file, () => null, context)) as Preview
    expect(preview.rows[0]!.problems).toEqual([
      expect.objectContaining({
        code: "place_ambiguous",
        params: { value: "Zzqx", places: "Zzqxdam, Netherlands" },
      }),
    ])
  })

  it("so is a nomination with that country", async () => {
    const state = await submitNomination(
      {
        name: `Demo Country ${run} Z`,
        country: "NL",
        place: "Zzqx",
        website: "",
        identification: "Labelled synthetic nomination",
        context: "",
        email: "",
        notify: false,
        confirmed: "",
        trap: "",
      },
      "203.0.113.250",
      {
        db: app,
        publicDb: db.pools.public,
        transport: new FakeTransport(),
        hmacSecret: process.env.ABUSE_HMAC_SECRET,
      },
    )
    expect(state.status === "invalid" && state.errors.place).toMatch(/Zzqxdam, Netherlands\./)
  })
})

describe("queues and report by country", () => {
  it("names each listing's, nomination's and batch's country, to stepped-up staff only", async () => {
    const [batch] = await db.asAdmin<{ id: string }>(
      `select b.id from public.import_batches b join public.sources o on o.id = b.source_id where o.name = $1`,
      [SOURCE.name],
    )
    const ids = [...made.shops, ...made.submissions, batch!.id]
    const countries = await staffRecordCountries(app, editor, ids)
    expect(ids.map((id) => countries!.get(id))).toEqual([["BE"], ["NL"], ["BE"], ["NL"], ["NL"]])
    expect(await staffRecordCountries(app, stranger, ids)).toBeNull()
  })

  it("the report and the stale queue count one country", async () => {
    const all = (await staffReport(app, editor))!
    const nl = (await staffReport(app, editor, "NL"))!
    const truth = await db.asAdmin<{ status: string; n: string }>(
      `select s.listing_status as status, count(*) as n from public.shops s
       join public.places p on p.id = s.place_id where s.merged_into is null and p.country = 'NL' group by 1`,
    )
    expect(nl.listings).toEqual(Object.fromEntries(truth.map((r) => [r.status, Number(r.n)])))
    const [waiting] = await db.asAdmin<{ n: string }>(
      `select count(*) as n from public.submissions n join public.places p on p.id = n.place_id
       where n.status = 'pending' and p.country = 'NL'`,
    )
    expect(nl.moderation.nominations.waiting).toBe(Number(waiting!.n))
    // The filter's options do not depend on the filter: every country with records, with its listings.
    expect(nl.countries).toEqual(all.countries)
    const listings = Object.values(nl.listings).reduce((a, b) => a + b!, 0)
    expect(nl.countries.find((c) => c.code === "NL")).toEqual({ code: "NL", listings })

    const stale = (await staffStaleQueue(app, editor, "NL"))!.map((r) => r.id)
    expect(stale).toContain(made.submissions[1])
    expect(stale).not.toContain(made.submissions[0])
    expect((await staffStaleQueue(app, editor))!.map((r) => r.id)).toEqual(
      expect.arrayContaining(made.submissions),
    )
    expect(await staffReport(app, stranger, "NL")).toBeNull()
    expect(await staffStaleQueue(app, stranger, "NL")).toBeNull()
  })
})
