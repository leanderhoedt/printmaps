import { readFileSync } from "node:fs"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { duplicateCandidates } from "../../lib/duplicates"
import { readGazetteer } from "../../lib/gazetteer"
import { previewImport, type ImportContext, type Preview } from "../../lib/imports/preview"
import { autoMapping, parseCsv, readRows } from "../../lib/imports/rows"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  staffAccount,
  staffSession,
  verifiedAccount,
} from "../support/staff-session"

// Ticket 52 (FR-036, FR-054.3, FR-022, D-052, D-059; TEST-SEAMS S10): the import's dry run through lib/imports and
// migration 0034, on the fixture files and the seeded listings (D01, D21). It reads; nothing is written.
const db = testDb()
const app = db.pools.app
const run = `t52-${Date.now()}`
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const fixture = (name: string) => readFileSync(`tests/fixtures/import/${name}`)
const csv = (text: string) => new TextEncoder().encode(text)
const ERASED = "owner@demo-print-house-01.example"
const HEADER = "name,place,postal_code,website,email,phone,description,lat,lng,capabilities\n"
let editor: Awaited<ReturnType<typeof staffSession>>
let context: ImportContext

const preview = async (bytes: Uint8Array) => {
  const answer = await previewImport(app, editor, bytes, () => null, context)
  if (!answer || !("rows" in answer)) throw new Error(`no preview: ${JSON.stringify(answer)}`)
  return answer as Preview
}
const codes = (p: Preview) => p.rows.map((r) => [r.n, r.problems.map((x) => x.code)])

beforeAll(async () => {
  editor = await staffAccount(db, run)
  EDITOR = editor.userId
  const terms = new Map(
    (
      await db.asAdmin<{ id: string; label: string }>(
        "select id, label from public.taxonomy_terms where active",
      )
    ).map((t) => [t.id, t.label]),
  )
  context = { places: (await readGazetteer(db.pools.public))!, terms }
})
afterAll(async () => {
  await db.asAdmin(
    "delete from public.erased_details where shop_id = $1 and value_hash = public.erased_hash(public.erased_words($2, 'BE'))",
    [D(1), ERASED],
  )
  await db.asAdmin(`delete from auth."user" where email = $1`, [`${run}@example.test`])
  await db.asAdmin("update public.shops set location_withheld_at = null where id = $1", [D(21)])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("CSV import dry run (S10)", () => {
  it("valid.csv previews six rows, D01 a possible duplicate of row 5, and writes nothing", async () => {
    const tables = [
      "shops",
      "sources",
      "shop_capabilities",
      "audit_events",
      "submissions",
      "shop_slugs",
    ]
    const count = () =>
      db.asAdmin<Record<string, string>>(
        `select ${tables.map((t) => `(select count(*) from public.${t}) as ${t}`).join(", ")}`,
      )
    const before = await count()
    const p = await preview(fixture("valid.csv"))
    expect(codes(p)).toEqual([2, 3, 4, 5, 6, 7].map((n) => [n, []]))
    expect(p.rows.find((r) => r.n === 5)!.candidates).toEqual([
      expect.objectContaining({ id: D(1), reasons: ["website_domain", "normalized_name"] }),
    ])
    expect(
      p.rows.filter((r) => r.n !== 5).every((r) => !r.candidates.some((c) => c.id === D(1))),
    ).toBe(true)
    expect(p.fileSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(await count()).toEqual(before)
  })

  it("invalid.csv: one clear problem per row; the formula cell stays text", async () => {
    const p = await preview(fixture("invalid.csv"))
    expect(codes(p)).toEqual([
      [2, ["name_missing"]],
      [3, ["website"]],
      [4, ["swapped"]],
      [5, ["outside"]],
      [6, ["formula"]],
      [7, ["postal"]],
    ])
    const formula = p.rows.find((r) => r.n === 6)!
    expect(formula.values.description).toBe('=HYPERLINK("https://phishing.example","Click")')
    expect(formula.problems[0]).toMatchObject({ field: "description", params: { sign: "=" } })
    expect(p.rows.find((r) => r.n === 5)!.problems[0]!.params).toMatchObject({ country: "Belgium" })
    expect(p.rows.find((r) => r.n === 7)!.problems[0]!.params).toMatchObject({
      value: "2000",
      place: "Ghent",
    })
  })

  it("a value erased from a listing on request is refused for it, with the reason (ticket 92)", async () => {
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'public_email', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words($2, 'BE') w`,
      [D(1), ERASED],
    )
    const p = await preview(
      csv(
        `${HEADER}Demo Print House 01,Ghent,9000,https://demo-print-house-01.example/,${ERASED},,,,,\n` +
          `Demo Print House 01,Ghent,9000,https://demo-print-house-01.example/,,,"Quotes: write to ${ERASED} today",,,\n`,
      ),
    )
    // Every imported text field is checked, a value inside a longer text too (is_erased reads runs of words).
    expect(p.rows.map((r) => r.problems)).toEqual([
      [{ field: "email", code: "erased", params: { listing: "Demo Print House 01" } }],
      [{ field: "description", code: "erased", params: { listing: "Demo Print House 01" } }],
    ])
  })

  it("a point for a listing marked town only is refused; without a point the row reads (D-059)", async () => {
    await db.asAdmin("update public.shops set location_withheld_at = now() where id = $1", [D(21)])
    const p = await preview(
      csv(
        `${HEADER}Demo Proximity 21,Ghent,9000,https://demo-proximity-21.example/,,,,51.05622,3.731,\n` +
          "Demo Proximity 21,Ghent,9000,https://demo-proximity-21.example/,,,,,,\n",
      ),
    )
    expect(p.rows[0]!.problems).toEqual([
      { field: "lat", code: "town_only", params: { listing: "Demo Proximity 21" } },
    ])
    expect(p.rows[1]!.problems).toEqual([])
    expect(p.rows[1]!.candidates.map((c) => c.id)).toContain(D(21))
  })

  it("the batch's answers are ticket 37's and a shop write's: candidates, postal codes and points agree", async () => {
    for (const file of ["valid.csv", "invalid.csv"]) {
      const records = parseCsv(fixture(file).toString())!
      const read = readRows(records, autoMapping(records[0]!), context.places, context.terms)
      const p = await preview(fixture(file))
      for (const row of read.filter((r) => r.place && r.values.name)) {
        const place = context.places.find((pl) => pl.slug === row.place)!
        const one = await duplicateCandidates(app, editor, {
          name: row.values.name!,
          website: row.website,
          place: place.id,
          point: row.point,
        })
        const batch = p.rows.find((r) => r.n === row.n)!.candidates
        expect(batch.map((c) => [c.id, c.reasons]).sort(), `${file} row ${row.n}`).toEqual(
          one!.map((c) => [c.id, c.reasons]).sort(),
        )
        // The shop write (check_shop_place) refuses exactly the rows the preview flags for their postal code or point.
        const client = await db.pools.admin.connect()
        try {
          await client.query("begin")
          const write = await client
            .query(
              `insert into public.shops (slug, name, place_id, postal_code, location, location_precision)
               values ($1, 'Parity', $2, $3, case when $4::float8 is not null
                 then extensions.st_point($4, $5, 4326)::extensions.geography end, 'exact')`,
              [
                `${run}-parity`,
                place.id,
                row.values.postal_code ?? null,
                row.point?.[0] ?? null,
                row.point?.[1] ?? null,
              ],
            )
            .then(
              () => "ok",
              (e: Error) => e.message,
            )
          const flagged = p.rows
            .find((r) => r.n === row.n)!
            .problems.some((x) => ["postal", "swapped", "outside", "uncovered"].includes(x.code))
          expect(write === "ok", `${file} row ${row.n}: ${write}`).toBe(!flagged)
        } finally {
          await client.query("rollback")
          client.release()
        }
      }
    }
  })

  it("only staff with a stepped-up session: anyone else is refused (null)", async () => {
    const stranger = await verifiedAccount(db, run, `${run}@example.test`)
    expect(await previewImport(app, stranger, fixture("valid.csv"), () => null, context)).toBeNull()
    const unstepped = await staffSession(db, `${run}-x`, EDITOR, { stepUp: false })
    expect(
      await previewImport(app, unstepped, fixture("valid.csv"), () => null, context),
    ).toBeNull()
    await db.asAdmin("delete from auth.session where token like $1", [`${run}-x-%`])
  })

  it("the database refuses more than 5000 rows itself", async () => {
    const rows = JSON.stringify(Array.from({ length: 5001 }, (_, i) => ({ n: i + 2 })))
    await expect(
      app.query("select * from public.import_check($1, $2, $3)", [
        editor.userId,
        editor.sessionToken,
        rows,
      ]),
    ).rejects.toMatchObject({ code: "22023" })
  })
})
