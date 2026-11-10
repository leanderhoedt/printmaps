import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { readGazetteer } from "../../lib/gazetteer"
import {
  applyImport,
  rollbackImport,
  staffImportBatches,
  type Applied,
} from "../../lib/imports/batches"
import type { ImportContext } from "../../lib/imports/preview"
import type { ImportSource } from "../../lib/imports/rows"
import { evidenceLabel } from "../../lib/shops/capability-labels"
import { testDb } from "../support/db"
import { staffSession } from "../support/staff-session"

// Ticket 57 (FR-036; TEST-SEAMS S10; D-052, D-059, D-042): approving a checked batch and rolling it back, through
// lib/imports/batches and migration 0035, on the fixture files and the seeded listings (D01).
const db = testDb()
const app = db.pools.app
const run = `t57-${Date.now()}`
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const D = (n: number) => `d0000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const fixture = (name: string) => new Uint8Array(readFileSync(`tests/fixtures/import/${name}`))
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
const SOURCE: ImportSource = {
  name: `Demo import fixtures ${run}`,
  type: "other",
  url: null,
  licence: "Test fixtures",
  acquisition: "Written for the tests",
  captured: "2026-11-01",
  attribution: "Print Shop Atlas tests",
  allowedUse: "Labelled synthetic rows, written for these tests.",
}
let editor: Awaited<ReturnType<typeof staffSession>>
let context: ImportContext

const apply = (file: string, confirmed: number[] = [], bytes = fixture(file)) =>
  applyImport(
    app,
    editor,
    { bytes, fileSha256: sha(fixture(file)), chosen: () => null, source: SOURCE, confirmed },
    context,
  )
const listings = (batch: string | null) =>
  db.asAdmin<{
    id: string
    name: string
    listing_status: string
    location_precision: string
    contact: string | null
  }>(
    `select id, name, listing_status, location_precision, contact_permission_on::text as contact
     from public.shops where import_batch_id = $1 order by name`,
    [batch],
  )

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
// Each test starts without the listings an earlier one imported (they would be its duplicates).
async function clearBatches() {
  await db.asAdmin(
    `delete from public.shop_memberships where shop_id in
       (select s.id from public.shops s join public.import_batches b on b.id = s.import_batch_id
        join public.sources o on o.id = b.source_id where o.name = $1)`,
    [SOURCE.name],
  )
  await db.asAdmin(
    `delete from public.shops where import_batch_id in
       (select b.id from public.import_batches b join public.sources o on o.id = b.source_id where o.name = $1)`,
    [SOURCE.name],
  )
  await db.asAdmin(
    "delete from public.import_batches where source_id in (select id from public.sources where name = $1)",
    [SOURCE.name],
  )
  await db.asAdmin("delete from public.sources where name = $1", [SOURCE.name])
}
beforeEach(clearBatches)
afterAll(async () => {
  await clearBatches()
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await db.asAdmin("delete from public.staff_factors where user_id = $1", [EDITOR])
  await db.end()
})

describe("CSV import: approve and roll back (S10)", () => {
  it("approving valid.csv, row 5 marked not a duplicate, creates six private drafts with provenance", async () => {
    const before = await db.asAdmin<{ n: string }>("select count(*) as n from public.public_shops")
    const done = (await apply("valid.csv", [5])) as Applied
    expect(done).toMatchObject({ created: 6, skipped: [], unread: 0 })
    const made = await listings(done.batch)
    expect(made.map((l) => l.listing_status)).toEqual(Array(6).fill("draft"))
    // A point makes an exact listing, a place alone a city-level one; contact details stay hidden (D-042).
    expect(made.find((l) => l.name === "Demo Import Press 01")).toMatchObject({
      location_precision: "exact",
      contact: null,
    })
    expect(made.find((l) => l.name === "Demo Import Works 03")).toMatchObject({
      location_precision: "city",
    })
    const evidence = await db.asAdmin<{
      term_id: string
      provision: string
      evidence_level: string
      source: string
      confirmed: string
    }>(
      `select c.term_id, c.provision, c.evidence_level, o.name as source, c.confirmed_at::text as confirmed
       from public.shop_capabilities c join public.shops s on s.id = c.shop_id
       join public.sources o on o.id = c.source_id
       where s.import_batch_id = $1 order by s.name, c.term_id`,
      [done.batch],
    )
    expect(evidence).toEqual(
      [
        expect.objectContaining({ term_id: "die_cutting", provision: "unknown" }),
        expect.objectContaining({ term_id: "digital", provision: "in_house" }),
        expect.objectContaining({ term_id: "digital", provision: "outsourced" }),
        expect.objectContaining({ term_id: "foil", provision: "in_house" }),
        expect.objectContaining({ term_id: "binding", provision: "in_house" }),
      ].map((e) =>
        expect.objectContaining({
          ...e.sample,
          evidence_level: "imported",
          source: SOURCE.name,
          confirmed: "2026-11-01",
        }),
      ),
    )
    // The profile's label for it: "Imported from {source} · {date}".
    expect(
      evidenceLabel({
        evidenceLevel: "imported",
        sourceName: evidence[0]!.source,
        confirmedAt: evidence[0]!.confirmed,
      }),
    ).toBe(`Imported from ${SOURCE.name} · 01 Nov 2026`)
    const [source] = await db.asAdmin<{
      license: string
      acquisition_method: string
      allowed_use: string
    }>("select license, acquisition_method, allowed_use from public.sources where name = $1", [
      SOURCE.name,
    ])
    expect(source).toEqual({
      license: SOURCE.licence,
      acquisition_method: SOURCE.acquisition,
      allowed_use: SOURCE.allowedUse,
    })
    // Nothing public changed; the approval is audited without values.
    expect(await db.asAdmin("select count(*) as n from public.public_shops")).toEqual(before)
    const [audit] = await db.asAdmin<{ details: Record<string, unknown> }>(
      "select details from public.audit_events where action = 'import.applied' and details ->> 'batch' = $1",
      [done.batch],
    )
    expect(audit!.details).toMatchObject({ created: 6, skipped: 0 })
    expect(JSON.stringify(audit!.details)).not.toContain("Demo Import")
  })

  it("without the mark, the possible duplicate of D01 is skipped; invalid.csv's rows are skipped with their reasons", async () => {
    const done = (await apply("valid.csv")) as Applied
    expect(done).toMatchObject({ created: 5, skipped: [{ n: 5, reason: "duplicate" }] })
    // invalid.csv: three rows have a problem in the file itself and are never sent; the database skips the other three.
    expect(await apply("invalid.csv")).toMatchObject({
      created: 0,
      skipped: [
        { n: 4, reason: "point" },
        { n: 5, reason: "point" },
        { n: 7, reason: "postal" },
      ],
      unread: 3,
    })
  })

  it("a file other than the one checked is refused; so is a source the database would not keep", async () => {
    const other = new TextEncoder().encode(
      new TextDecoder().decode(fixture("valid.csv")) + "Demo Import Extra 08,Ghent,,,,,,,,\n",
    )
    expect(await apply("valid.csv", [], other)).toBe("changed")
    await expect(
      app.query("select * from public.import_apply($1, $2, $3, $4, $5)", [
        editor.userId,
        editor.sessionToken,
        JSON.stringify({ ...SOURCE, type: "osm" }),
        sha(fixture("valid.csv")),
        "[]",
      ]),
    ).rejects.toMatchObject({ code: "22023" })
  })

  it("rolling back deletes untouched drafts, suppresses an untouched published listing, keeps a touched one; once", async () => {
    const done = (await apply("valid.csv", [5])) as Applied
    const made = await listings(done.batch)
    const [published, owned] = [made[0]!, made[1]!]
    // Published the way an editor publishes (ticket 25), which bumps updated_at with status_changed_at.
    await new Promise((done) => setTimeout(done, 1100))
    expect(
      (
        await app.query(
          "select public.change_listing_status($1, $2, $3, 'draft', 'published', $4) as r",
          [editor.userId, editor.sessionToken, published.id, "Checked against the shop's website"],
        )
      ).rows[0].r,
    ).toBe("done")
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [owned.id, EDITOR],
    )
    const d01 = await db.asAdmin(
      "select name, listing_status, updated_at from public.shops where id = $1",
      [D(1)],
    )
    const back = await rollbackImport(app, editor, done.batch!, "Wrong source file")
    expect(back).toEqual({
      deleted: 4,
      suppressed: [published.id],
      kept: [{ id: owned.id, name: owned.name, slug: expect.any(String) }],
    })
    expect((await listings(done.batch)).map((l) => [l.id, l.listing_status])).toEqual(
      [
        [published.id, "suppressed"],
        [owned.id, "draft"],
      ].sort((a, b) => made.findIndex((m) => m.id === a[0]) - made.findIndex((m) => m.id === b[0])),
    )
    expect(
      await db.asAdmin("select name, listing_status, updated_at from public.shops where id = $1", [
        D(1),
      ]),
    ).toEqual(d01)
    expect(await rollbackImport(app, editor, done.batch!, "Again")).toBe("gone")
    const [audit] = await db.asAdmin<{ details: Record<string, unknown> }>(
      "select details from public.audit_events where action = 'import.rolled_back' and details ->> 'batch' = $1",
      [done.batch],
    )
    expect(audit!.details).toMatchObject({
      deleted: 4,
      suppressed: [published.id],
      kept: [owned.id],
      reason: "Wrong source file",
    })
    // The suppression as ticket 25 records one, with its batch.
    expect(
      await db.asAdmin(
        "select details ->> 'to' as to from public.audit_events where action = 'listing.suppressed' and details ->> 'batch' = $1",
        [done.batch],
      ),
    ).toEqual([{ to: "suppressed" }])
    const batches = (await staffImportBatches(app, editor))!
    expect(batches.find((b) => b.id === done.batch)).toMatchObject({
      source: SOURCE.name,
      created: 6,
      rollback: { deleted: 4, suppressed: 1 },
    })
  })

  it("approving never brings back an erased value or a point for a town-only listing, even when marked (D-052, D-059)", async () => {
    const ERASED = "owner@demo-print-house-01.example"
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'public_email', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words($2, 'BE') w on conflict do nothing`,
      [D(1), ERASED],
    )
    await db.asAdmin("update public.shops set location_withheld_at = now() where id = $1", [D(21)])
    try {
      const file = new TextEncoder().encode(
        "name,place,postal_code,website,email,lat,lng\n" +
          `Demo Print House 01,Ghent,9000,https://demo-print-house-01.example/,${ERASED},,\n` +
          "Demo Proximity 21,Ghent,9000,https://demo-proximity-21.example/,,51.05622,3.731\n",
      )
      const done = (await applyImport(
        app,
        editor,
        {
          bytes: file,
          fileSha256: sha(file),
          chosen: () => null,
          source: SOURCE,
          confirmed: [2, 3],
        },
        context,
      )) as Applied
      expect(done).toMatchObject({
        created: 0,
        skipped: [
          { n: 2, reason: "refused" },
          { n: 3, reason: "refused" },
        ],
      })
    } finally {
      await db.asAdmin(
        "delete from public.erased_details where shop_id = $1 and value_hash = public.erased_hash(public.erased_words($2, 'BE'))",
        [D(1), ERASED],
      )
      await db.asAdmin("update public.shops set location_withheld_at = null where id = $1", [D(21)])
    }
  })

  it("only staff with a stepped-up session", async () => {
    const unstepped = await staffSession(db, `${run}-x`, EDITOR, { stepUp: false })
    expect(
      await applyImport(
        app,
        unstepped,
        {
          bytes: fixture("valid.csv"),
          fileSha256: sha(fixture("valid.csv")),
          chosen: () => null,
          source: SOURCE,
          confirmed: [],
        },
        context,
      ),
    ).toBeNull()
    expect(await rollbackImport(app, unstepped, D(1), "Nope")).toBeNull()
    expect(await staffImportBatches(app, unstepped)).toBeNull()
    await db.asAdmin("delete from auth.session where token like $1", [`${run}-x-%`])
  })
})
