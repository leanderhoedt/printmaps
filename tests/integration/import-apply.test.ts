import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { readGazetteer } from "../../lib/gazetteer"
import {
  applyImport,
  rollbackImport,
  staffImportBatches,
  type Applied,
  type Decision,
  type RolledBack,
} from "../../lib/imports/batches"
import { previewImport, seenOf, type ImportContext, type Preview } from "../../lib/imports/preview"
import type { ImportSource } from "../../lib/imports/rows"
import { evidenceLabel } from "../../lib/shops/capability-labels"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Ticket 57 (FR-036; TEST-SEAMS S10; D-052, D-059, D-042): approving a checked batch and rolling it back, through
// lib/imports/batches and migrations 0035 and 0036, on the fixture files and the seeded listings (D01). Ticket 95:
// duplicates within one file, the editor's decisions, approvals applied once, and D-063's rollback conditions.
const db = testDb()
const app = db.pools.app
const run = `t57-${Date.now()}`
let EDITOR = "" // this file's own editor (staffAccount, beforeAll)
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

/** The preview of a file, as an editor sees it before deciding. */
const check = async (bytes: Uint8Array) =>
  (await previewImport(app, editor, bytes, () => null, context)) as Preview
/** Decisions on the given rows, made on what the preview shows for them (ticket 95). */
const decide = async (
  bytes: Uint8Array,
  rows: number[],
  choice: Decision["choice"] = "business",
) => {
  const preview = await check(bytes)
  return Object.fromEntries(
    rows.map((n) => [n, { choice, seen: preview.rows.find((r) => r.n === n)!.seen! }]),
  )
}
/** What the approval form sends of the check it was made on: its time and its columns. */
type Checked = { checkedAt: string; checkedMapping: string }
const checkedOf = (preview: Preview): Checked => ({
  checkedAt: preview.checkedAt,
  checkedMapping: JSON.stringify(preview.mapping),
})
/** An approval of `bytes`, on a check made now unless one is given. */
const applyBytes = async (
  bytes: Uint8Array,
  decisions: Record<string, Decision> = {},
  source: ImportSource = SOURCE,
  checked?: Checked,
) =>
  applyImport(
    app,
    editor,
    {
      bytes,
      fileSha256: sha(bytes),
      chosen: () => null,
      source,
      decisions,
      ...(checked ?? checkedOf(await check(bytes))),
    },
    context,
  )
const apply = async (file: string, decided: number[] = []) =>
  applyBytes(fixture(file), await decide(fixture(file), decided))
const csv = (text: string) => new TextEncoder().encode(text)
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
  await removeStaffAccounts(db)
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
    expect(
      await applyImport(
        app,
        editor,
        {
          bytes: other,
          fileSha256: sha(fixture("valid.csv")),
          chosen: () => null,
          source: SOURCE,
          decisions: {},
          ...checkedOf(await check(fixture("valid.csv"))),
        },
        context,
      ),
    ).toBe("changed")
    // Columns other than the checked ones (a mapping changed after the check) need a new check too.
    const checked = checkedOf(await check(fixture("valid.csv")))
    const moved = { ...JSON.parse(checked.checkedMapping), website: null }
    expect(
      await applyBytes(fixture("valid.csv"), {}, SOURCE, {
        ...checked,
        checkedMapping: JSON.stringify(moved),
      }),
    ).toBe("changed")
    await expect(
      app.query("select * from public.import_apply($1, $2, $3, $4, $5, $6, $7)", [
        editor.userId,
        editor.sessionToken,
        JSON.stringify({ ...SOURCE, type: "osm" }),
        sha(fixture("valid.csv")),
        JSON.stringify([{ n: 2, name: "Demo Import Press 01", place: "ghent" }]),
        "{}",
        sha(new TextEncoder().encode("key")),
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
      kept: [owned.id],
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
    // A second rollback changes nothing and returns the record (D-063: idempotent); an unknown batch is "gone".
    expect(await rollbackImport(app, editor, done.batch!, "Again")).toEqual(back)
    expect(await rollbackImport(app, editor, D(1), "Not a batch")).toBe("gone")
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
      decided: 1,
      deleted: 4,
      suppressed: 1,
      kept: [{ id: owned.id, name: owned.name }],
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
      const done = (await applyBytes(file, await decide(file, [2, 3]))) as Applied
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

  it("a file that lists a business twice: each later row is a possible duplicate of the earlier, decided by the editor (ticket 95)", async () => {
    const file = csv(
      "name,place,postal_code,website,phone\n" +
        "Demo Twinset Press,Ghent,9000,https://demo-twinset.example/,+32 9 000 00 01\n" + // 2
        "Demo Twinset Press,Ghent,9000,https://demo-twinset.example/,+32 9 000 00 01\n" + // 3: the same row again
        "DEMO TWINSET PRESS BV,Ghent,9000,,\n" + // 4: case, a legal form
        "Demo Twinsett Press,Ghent,9000,,\n" + // 5: another spelling
        "Demo Chain Copy,Ghent,9000,https://demo-chain-copy.example/,\n" + // 6
        "Demo Chain Copy,Antwerp,2000,https://demo-chain-copy.example/,\n" + // 7: a branch elsewhere
        "Demo Twinset Studio,Antwerp,2000,https://demo-twinset.example/,+32 3 000 00 09\n" + // 8: same website, other values
        "Démo Ateliér Unique,Liège,4000,,\n", // 9: nothing alike
    )
    const preview = await check(file)
    const row = (n: number) => preview.rows.find((r) => r.n === n)!
    expect(row(2).fileMatches).toEqual([])
    expect(row(3).fileMatches).toEqual([
      { n: 2, reasons: ["website_domain", "normalized_name"], differs: [] },
    ])
    expect(row(4).fileMatches.map((m) => [m.n, m.reasons])).toEqual([
      [2, ["normalized_name"]],
      [3, ["normalized_name"]],
    ])
    expect(row(5).fileMatches.map((m) => [m.n, m.reasons])).toEqual([
      [2, ["similar_name"]],
      [3, ["similar_name"]],
      [4, ["similar_name"]],
    ])
    expect(row(7).fileMatches).toEqual([
      { n: 6, reasons: ["website_domain", "normalized_name"], differs: ["place", "postal_code"] },
    ])
    expect(row(8).fileMatches.find((m) => m.n === 2)).toEqual({
      n: 2,
      reasons: ["website_domain"],
      differs: ["name", "place", "postal_code", "phone"],
    })
    expect(row(9).fileMatches).toEqual([])
    expect(row(9).seen).toBeNull()
    // Undecided: only the first of each and the unique row are imported. A branch, said so, is imported too.
    const done = (await applyBytes(file, {
      7: { choice: "location", seen: row(7).seen! },
    })) as Applied
    expect(done.created).toBe(4)
    expect(done.skipped).toEqual([3, 4, 5, 8].map((n) => ({ n, reason: "duplicate" })))
    const [batch] = await db.asAdmin<{ decisions: Record<string, string> }>(
      "select decisions from public.import_batches where id = $1",
      [done.batch],
    )
    expect(batch!.decisions).toEqual({ 7: { choice: "location", seen: row(7).seen } })
  })

  it("a row like a listing and an earlier row needs a decision on both; a decision on less is stale (ticket 95)", async () => {
    const file = csv(
      "name,place,postal_code,website\n" +
        "Demo Print House 01 BV,Ghent,9000,https://www.demo-print-house-01.example/\n" + // 2: like D01
        "Demo Print House 01,Ghent,9000,https://demo-print-house-01.example/\n", // 3: like D01 and row 2
    )
    const preview = await check(file)
    expect(preview.rows.find((r) => r.n === 3)!.seen).toBe(seenOf([D(1)], [2]))
    // Decided on D01 alone (what an older preview showed): the row now also repeats row 2, so it is stale.
    const done = (await applyBytes(file, {
      2: { choice: "business", seen: preview.rows.find((r) => r.n === 2)!.seen! },
      3: { choice: "business", seen: seenOf([D(1)], [])! },
    })) as Applied
    expect(done).toMatchObject({ created: 1, skipped: [{ n: 3, reason: "stale" }] })
    // Decided on everything the preview shows (a listing and an earlier row: the database's hash equals the app's).
    await clearBatches()
    expect(await applyBytes(file, await decide(file, [2, 3]))).toMatchObject({
      created: 2,
      skipped: [],
    })
  })

  it("an approval sent twice is applied once; two approvals at once never both create a business (ticket 95)", async () => {
    const decisions = await decide(fixture("valid.csv"), [5])
    const checked = checkedOf(await check(fixture("valid.csv")))
    // A double click: both arrive at once, and one waits for the other.
    const [first, again] = (await Promise.all([
      applyBytes(fixture("valid.csv"), decisions, SOURCE, checked),
      applyBytes(fixture("valid.csv"), decisions, SOURCE, checked),
    ])) as Applied[]
    expect([first!.repeated, again!.repeated].sort()).toEqual([false, true])
    expect({ ...again!, repeated: false }).toEqual({ ...first!, repeated: false })
    expect(await listings(first!.batch)).toHaveLength(6)
    // The same tab sent again after a rollback is refused; a new check imports the file anew.
    await rollbackImport(app, editor, first!.batch!, "Wrong file")
    expect(await applyBytes(fixture("valid.csv"), decisions, SOURCE, checked)).toBe("rolledBack")
    expect(await applyBytes(fixture("valid.csv"), decisions)).toMatchObject({ created: 6 })
    await clearBatches()
    // Two different approvals of one file at the same moment: one at a time, so the second finds the first's drafts.
    const [a, b] = (await Promise.all([
      applyBytes(fixture("valid.csv"), decisions),
      applyBytes(fixture("valid.csv"), decisions, { ...SOURCE, licence: "Another licence" }),
    ])) as Applied[]
    expect(a!.created + b!.created).toBe(6)
  })

  it("a row the editor skipped stays skipped, even when nothing matches it now (ticket 95)", async () => {
    const done = (await applyBytes(fixture("valid.csv"), {
      ...(await decide(fixture("valid.csv"), [5])),
      2: { choice: "skip" },
    })) as Applied
    expect(done).toMatchObject({ created: 5, skipped: [{ n: 2, reason: "duplicate" }] })
  })

  it("an accented spelling of an earlier row is a possible duplicate of it; one place, however named (ticket 95)", async () => {
    const preview = await check(
      csv("name,place\n" + "Demo Atelier Leger,Liège\n" + "Démo Ateliér Léger,Luik\n"),
    )
    expect(preview.rows.find((r) => r.n === 3)!.fileMatches).toEqual([
      { n: 2, reasons: ["normalized_name"], differs: ["name"] },
    ])
  })

  it("imported email and phone are not stored until D-064's conditions are met", async () => {
    const done = (await apply("valid.csv", [5])) as Applied
    const [press] = await db.asAdmin<{ email: string | null; phone: string | null }>(
      "select public_email as email, public_phone as phone from public.shops where import_batch_id = $1 and name = $2",
      [done.batch, "Demo Import Press 01"],
    )
    expect(press).toEqual({ email: null, phone: null })
  })

  it("a rollback keeps a draft a nomination points at, or one with an erasure (D-063)", async () => {
    const done = (await apply("valid.csv", [5])) as Applied
    const made = await listings(done.batch)
    const [pointed, erased] = [made[0]!, made[1]!]
    await db.asAdmin(
      `insert into public.submissions (shop_name, name_key, place_id, status, context, hinted_shop_id)
       select 'Demo Pointed', 'demo pointed', p.id, 'pending', $2, $1 from public.places p where p.slug = 'ghent'`,
      [pointed.id, run],
    )
    await db.asAdmin(
      `insert into public.erased_details (shop_id, field, value_hash, words)
       select $1, 'description', public.erased_hash(w), cardinality(string_to_array(w, ' '))
       from public.erased_words('a removed sentence', 'BE') w`,
      [erased.id],
    )
    try {
      const back = (await rollbackImport(app, editor, done.batch!, "Wrong file")) as RolledBack
      expect(back.deleted).toBe(4)
      expect([...back.kept].sort()).toEqual([pointed.id, erased.id].sort())
    } finally {
      await db.asAdmin("delete from public.submissions where context = $1", [run])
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
          decisions: {},
          ...checkedOf(await check(fixture("valid.csv"))),
        },
        context,
      ),
    ).toBeNull()
    expect(await rollbackImport(app, unstepped, D(1), "Nope")).toBeNull()
    expect(await staffImportBatches(app, unstepped)).toBeNull()
    await db.asAdmin("delete from auth.session where token like $1", [`${run}-x-%`])
  })
})
