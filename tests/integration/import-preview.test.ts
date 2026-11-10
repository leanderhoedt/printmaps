import { readFileSync } from "node:fs"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { readGazetteer } from "../../lib/gazetteer"
import { previewImport, type ImportContext, type Preview } from "../../lib/imports/preview"
import { testDb } from "../support/db"
import { staffSession, verifiedAccount } from "../support/staff-session"

// Ticket 52 (FR-036, FR-054.3, FR-022, D-052, D-059; TEST-SEAMS S10): the import's dry run through lib/imports and
// migration 0034, on the fixture files and the seeded listings (D01, D21). It reads; nothing is written.
const db = testDb()
const app = db.pools.app
const run = `t52-${Date.now()}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const fixture = (name: string) => readFileSync(`tests/fixtures/import/${name}`)
const csv = (text: string) => new TextEncoder().encode(text)
const ERASED = "owner@demo-print-house-01.example"
const HEADER = "name,place,postal_code,website,email,phone,description,lat,lng,capabilities\n"
let editor: Awaited<ReturnType<typeof staffSession>>
let context: ImportContext

const preview = async (bytes: Uint8Array) => {
  const answer = await previewImport(app, editor, bytes, null, context)
  if (!answer || !("rows" in answer)) throw new Error(`no preview: ${JSON.stringify(answer)}`)
  return answer as Preview
}
const codes = (p: Preview) => p.rows.map((r) => [r.n, r.problems.map((x) => x.code)])

beforeAll(async () => {
  editor = await staffSession(db, run, EDITOR)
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
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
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
        `${HEADER}Demo Print House 01,Ghent,9000,https://demo-print-house-01.example/,${ERASED},,,,,\n`,
      ),
    )
    expect(p.rows[0]!.problems).toEqual([
      { field: "email", code: "erased", params: { listing: "Demo Print House 01" } },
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

  it("only staff with a stepped-up session: anyone else is refused (null)", async () => {
    const stranger = await verifiedAccount(db, run, `${run}@example.test`)
    expect(await previewImport(app, stranger, fixture("valid.csv"), null, context)).toBeNull()
    const unstepped = await staffSession(db, `${run}-x`, EDITOR, { stepUp: false })
    expect(await previewImport(app, unstepped, fixture("valid.csv"), null, context)).toBeNull()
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
