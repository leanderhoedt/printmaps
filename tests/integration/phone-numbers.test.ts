import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { previewImport, type Preview } from "../../lib/imports/preview"
import { FakeTransport } from "../../lib/mail/transport"
import { ownerShops, proposalError, proposeEdit } from "../../lib/owners"
import { decideReport, submitReport, type ReportInput } from "../../lib/reports"
import { testDb } from "../support/db"
import { removeStaffAccounts, staffAccount, staffSession } from "../support/staff-session"

// Geo-expansion ticket 06 (ADR-0012 §7, D-084 §7, D-052): a phone number is read in its listing's country and stored
// in E.164 (lib/shops/phone.ts, lib/owners.ts), and erasure (migrations 0053, 0054; D-086) keeps finding every number
// erased before, however it is written, while a number erased now is found in its national and international forms.
// Fixture listings in Ghent and in places made here; the US, Italy and the UK get a fixture country row only when the
// database has none (real codes: the phone library reads real regions), removed afterwards with everything made here.
// The numbers are test fixtures, never a shop's: the UK's are Ofcom's drama range, the US's NANP's fictional 555-01xx,
// the others numbers in allocated ranges (the full metadata refuses the rest).
const db = testDb()
const app = db.pools.app
const run = `tap-geo06-${Date.now()}`
const OWNER1 = "c0000000-0000-4000-8000-000000000003"
const FIXTURE_SOURCE = "b0000000-0000-4000-8000-000000000002"
const GHENT = "a0000000-0000-4000-8000-000000000001"
const FOREIGN = [
  // code, name, calling code, trunk prefix, fixture place
  ["US", "United States", "1", "1", "new-york"],
  ["IT", "Italy", "39", null, "rome"],
  ["GB", "United Kingdom", "44", "0", "london"],
  ["NL", "Netherlands", "31", "0", "rotterdam"],
  ["LU", "Luxembourg", "352", null, "luxembourg"],
] as const
const NET = Math.floor(Date.now() / 60_000) % 250
let client = 0
let made: string[] = [] // fixture country rows this file inserted
const shops: Record<string, string> = {}
let owner: Awaited<ReturnType<typeof staffSession>>
let editor: Awaited<ReturnType<typeof staffSession>>

const erased = (shop: string, value: string) =>
  db
    .asAdmin<{ erased: boolean }>("select public.is_erased($1, $2) as erased", [shop, value])
    .then((rows) => rows[0]!.erased)
/** An erasure as migrations 0026 and 0027 recorded it, before this ticket: the hash of erased_words alone. */
const legacyErasure = (shop: string, value: string, country: string) =>
  db.asAdmin(
    `insert into public.erased_details (shop_id, field, value_hash, words)
     select $1, 'public_phone', public.erased_hash(w), cardinality(string_to_array(w, ' '))
     from public.erased_words($2, $3) w on conflict do nothing`,
    [shop, value, country],
  )
/** An erasure now (0053's erase_detail), of the phone the listing shows. */
const erase = (shop: string) =>
  db.asAdmin(
    "select public.erase_detail($1, 'public_phone', null, $2, null, null, 'A private number', null, false)",
    [shop, editor.userId],
  )
const pending = async (shop: string) =>
  (await ownerShops(app, owner))!.find((s) => s.id === shop)!.pending.public_phone

beforeAll(async () => {
  editor = await staffAccount(db, run)
  owner = await staffSession(db, run, OWNER1, { stepUp: false })
  made = (
    await db.asAdmin<{ code: string }>(
      `insert into public.countries (code, name_en, postal_check, calling_code, trunk_prefix, address_format)
       select * from (values ('US', 'United States', 'none'::public.postal_check, '1', '1', '{place} · {country}'),
                             ('IT', 'Italy', 'none', '39', null, '{place} · {country}'),
                             ('GB', 'United Kingdom', 'none', '44', '0', '{place} · {country}')) v
       on conflict (code) do nothing returning code`,
    )
  ).map((r) => r.code)
  for (const [country, , , , place] of FOREIGN)
    await db.asAdmin(
      `insert into public.places (slug, country, municipality, name_en, name_nl, postal_codes, reference_point,
                                  land_area_km2, source_id)
       values ($1, $2, $3, $3, $3, '{}', 'SRID=4326;POINT(-40 10)', 10, $4)`,
      [`${run}-${place}`, country, `Phonetown ${place}`, FIXTURE_SOURCE],
    )
  for (const [key, place, status] of [
    ["BE", GHENT, "published"],
    ...FOREIGN.map(([country, , , , place]) => [country, `${run}-${place}`, "draft"]),
  ] as const) {
    const [row] = await db.asAdmin<{ id: string }>(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values ($1, $2, (select id from public.places where slug = $3 or id::text = $3), 'city', $4, true)
       returning id`,
      [`${run}-${key.toLowerCase()}`, `Demo Phone Shop ${key} ${run}`, place, status],
    )
    shops[key] = row!.id
    await db.asAdmin(
      "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'test')",
      [row!.id, OWNER1],
    )
  }
})
afterAll(async () => {
  const ids = Object.values(shops)
  await db.asAdmin("delete from public.submissions where hinted_shop_id = any ($1)", [ids])
  await db.asAdmin("delete from public.shops where id = any ($1)", [ids])
  await db.asAdmin("delete from public.places where slug like $1", [`${run}-%`])
  await db.asAdmin("delete from public.countries where code = any ($1)", [made])
  await db.asAdmin("delete from auth.session where token like $1", [`${run}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

describe("an owner's phone number, read in the listing's country", () => {
  it("is stored in E.164: BE, NANP, Italy's kept 0, the UK nationally and internationally", async () => {
    for (const [key, written, e164] of [
      ["BE", "09 223 45 67", "+3292234567"],
      ["US", "(212) 555-0100", "+12125550100"],
      ["IT", "06 1234 5678", "+390612345678"],
      ["GB", "020 7946 0000", "+442079460000"],
      ["GB", "+44 20 7946 0000", "+442079460000"],
      ["BE", "+1 212 555 0100", "+12125550100"], // a valid international number, wherever the listing is
    ]) {
      expect(await proposeEdit(app, owner, shops[key]!, "public_phone", written!), written).toBe(
        "done",
      )
      expect(await pending(shops[key]!), written).toBe(e164)
    }
  })

  it("is refused when it is not valid in the listing's country, and the message names the country", async () => {
    expect(await proposeEdit(app, owner, shops.US!, "public_phone", "09 223 45 67")).toBe("invalid")
    // In no allocated Belgian range: refused, though its length is a Belgian number's.
    expect(await proposeEdit(app, owner, shops.BE!, "public_phone", "09 123 45 67")).toBe("invalid")
    const [us] = (await ownerShops(app, owner))!.filter((s) => s.id === shops.US)
    expect(us).toMatchObject({ country: "US" })
    expect(proposalError("public_phone", "09 223 45 67", us!)).toContain("United States")
    expect(proposalError("public_phone", "(212) 555-0100", us!)).toBeNull()
  })
})

describe("erasure keeps matching (D-052, ADR-0012 §7)", () => {
  it("erased_words, which every earlier erasure hashed, is byte-identical for BE, NL and LU values", async () => {
    // Recorded from migration 0026's erased_words before this ticket.
    const corpus = [
      ["+32 9 123 45 67", "BE", "3291234567"],
      ["09 123 45 67", "BE", "3291234567"],
      ["+32 (0)9 123 45 67", "BE", "3291234567"],
      ["0032 9 123 45 67", "BE", "3291234567"],
      ["09/123.45.67", "BE", "3291234567"],
      ["Call Jan on 0470 99 88 77", "BE", "call jan on 32470998877"],
      ["010 123 4567", "NL", "31101234567"],
      ["+31 (0)10 123 4567", "NL", "31101234567"],
      ["06-12345678", "NL", "31612345678"],
      ["621 123 456", "LU", "621123456"],
      ["+352 621 123 456", "LU", "352621123456"],
      ["00352 621 123 456", "LU", "352621123456"],
      ["Hello@Copy-Shop-07.example", "BE", "hello copy shop 07 example"],
      ["Marie Exemplaire", "BE", "marie exemplaire"],
    ]
    const rows = await db.asAdmin<{ words: string }>(
      "select public.erased_words(v, c) as words from unnest($1::text[], $2::text[]) with ordinality u(v, c, n) order by n",
      [corpus.map((c) => c[0]), corpus.map((c) => c[1])],
    )
    expect(rows.map((r) => r.words)).toEqual(corpus.map((c) => c[2]))
  })

  it("finds every number erased before this change in each of its other forms", async () => {
    const corpus: [string, string, string, string[]][] = [
      [
        "BE",
        "BE",
        "09 223 45 67",
        [
          "+32 9 223 45 67",
          "+32 (0)9 223 45 67",
          "0032 9 223 45 67",
          "09/223.45.67",
          "+3292234567",
          "Call +32 9 223 45 67 today",
        ],
      ],
      ["NL", "NL", "010 123 4567", ["+31 10 123 4567", "+31 (0)10 123 4567", "+31101234567"]],
      // Luxembourg has no trunk prefix: a national number was hashed without its calling code.
      ["LU", "LU", "621 123 456", ["+352 621 123 456", "00352 621 123 456", "+352621123456"]],
      ["LU", "LU", "+352 26 12 34 56", ["26 12 34 56", "+35226123456"]],
    ]
    for (const [key, country, value, alternates] of corpus) {
      await legacyErasure(shops[key]!, value, country)
      for (const alternate of alternates)
        expect(await erased(shops[key]!, alternate), `${value} as ${alternate}`).toBe(true)
    }
    expect(await erased(shops.BE!, "+32 9 233 45 67")).toBe(false)
    expect(await erased(shops.LU!, "+352 621 123 457")).toBe(false)
  })

  it("finds a number erased now in its national and international forms, and scrubs them from the text", async () => {
    const cases = [
      [
        "US",
        "+12125550100",
        ["(212) 555-0100", "212-555-0100", "+1 212 555 0100", "1 212 555 0100"],
        "Call (212) 555-0100 for quotes.",
      ],
      [
        "IT",
        "+390612345678",
        ["06 1234 5678", "+39 06 1234 5678", "0039 06 1234 5678"],
        "Chiamate lo 06 1234 5678.",
      ],
      [
        "GB",
        "+442079460000",
        ["020 7946 0000", "+44 20 7946 0000", "+44 (0)20 7946 0000", "0044 20 7946 0000"],
        "Ring +44 (0)20 7946 0000 first.",
      ],
    ] as const
    for (const [key, stored, alternates, description] of cases) {
      await db.asAdmin(
        "update public.shops set public_phone = $2, description = $3 where id = $1",
        [shops[key], stored, description],
      )
      await erase(shops[key]!)
      const [after] = await db.asAdmin<{ phone: string | null; description: string }>(
        "select public_phone as phone, description from public.shops where id = $1",
        [shops[key]],
      )
      expect(after!.phone).toBeNull()
      expect(after!.description, key).toContain("[removed on request]")
      for (const alternate of alternates) {
        expect(after!.description, key).not.toContain(alternate)
        expect(await erased(shops[key]!, alternate), alternate).toBe(true)
        expect(await erased(shops[key]!, `Text us on ${alternate}.`), alternate).toBe(true)
        expect(
          await proposeEdit(app, owner, shops[key]!, "public_phone", alternate),
          alternate,
        ).toBe("erased")
      }
    }
  })

  it("compares a short national number as a whole value only, never as a number inside text (D-086)", async () => {
    const shop = shops.LU!
    const text = "Runs up to 200 000 sheets a day; open until 20:00:00."
    await db.asAdmin(
      "update public.shops set public_phone = '+352 20 00 00', description = $2 where id = $1",
      [shop, text],
    )
    await erase(shop)
    const [after] = await db.asAdmin<{ description: string }>(
      "select description from public.shops where id = $1",
      [shop],
    )
    expect(after!.description).toBe(text) // nothing scrubbed
    expect(await erased(shop, text)).toBe(false)
    expect(await erased(shop, "20:00:00")).toBe(false)
    // The number itself, as a field's whole value, in any form.
    for (const written of ["+352 20 00 00", "00352 200 000", "20 00 00", "200000"])
      expect(await erased(shop, written), written).toBe(true)
  })

  it("never brings an erased Ghent number back through an owner, a correction or an import", async () => {
    const shop = shops.BE!
    const name = `Demo Phone Shop BE ${run}`
    await db.asAdmin(
      "update public.shops set public_phone = '+3292234567', contact_permission_on = current_date, contact_source = 'self_report' where id = $1",
      [shop],
    )
    await erase(shop)
    const written = "+32 (0)9 223 45 67"
    expect(await proposeEdit(app, owner, shop, "public_phone", written)).toBe("erased")
    // A visitor's correction of the description carrying it: the editor's approval refuses it.
    const sent = await submitReport(
      shop,
      {
        kind: "correction",
        field: "description",
        value: `Risograph. Call ${written}.`,
        evidence: "",
        details: "",
        email: "",
        notify: false,
        trap: "",
      } satisfies ReportInput,
      `198.51.${NET}.${++client}`,
      {
        db: app,
        publicDb: db.pools.public,
        transport: new FakeTransport(),
        hmacSecret: process.env.ABUSE_HMAC_SECRET,
      },
    )
    expect(sent.status).toBe("received")
    const [correction] = await db.asAdmin<{ id: string }>(
      "select id from public.reports where shop_id = $1 and kind = 'correction' and owner_id is null",
      [shop],
    )
    expect(
      await decideReport(app, editor, correction!.id, "approved", "Checked", ""),
    ).toMatchObject({ outcome: "erased" })
    // An import row for the same business carrying it is refused for that listing.
    const terms = new Map<string, string>()
    const preview = (await previewImport(
      app,
      editor,
      new TextEncoder().encode(`name,place,phone\n${name},Ghent,${written}\n`),
      () => null,
      { publicDb: db.pools.public, terms },
    )) as Preview
    expect(preview.rows[0]!.problems).toEqual([
      { field: "phone", code: "erased", params: { listing: name } },
    ])
  })
})
