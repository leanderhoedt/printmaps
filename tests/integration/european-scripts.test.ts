import { createHash } from "node:crypto"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import {
  decodeCursor,
  encodeCursor,
  NO_FACETS,
  parseQuery,
  searchFor,
} from "../../lib/discovery/query"
import { searchShops } from "../../lib/discovery/search"
import { withPlaces } from "../../lib/gazetteer"
import { applyImport } from "../../lib/imports/batches"
import { previewImport, type ImportContext, type Preview } from "../../lib/imports/preview"
import { decideSubmission, renameListing, type Actor } from "../../lib/listings"
import { FakeTransport } from "../../lib/mail/transport"
import { submitNomination, type NominationDeps, type NominationInput } from "../../lib/nominations"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffAccount } from "../support/staff-session"

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} })) // outside Next.js

// Geo-expansion ticket 07 (ADR-0012 §5, §9; D-084 §9; FR-006, FR-011 name order): shop names in extended Latin, Greek
// and Cyrillic are found with or without their accents, order as letters, and get readable ASCII slugs. Labelled demo
// shops in Ghent that this file adds and deletes.
const db = testDb()
const app = db.pools.app
const PREFIX = runPrefix("t07")
const GHENT = "a0000000-0000-4000-8000-000000000001"
const NAMES = [
  "Drukarnia Łódź",
  "Tipografia Brașov",
  "Τυπογραφείο Θεσσαλονίκης",
  "Печатница Пловдив",
  // Order checks only: "Łódź" sorts under l, before "Lublin"; an accented capital sorts as its letter.
  "Drukarnia Lublin",
  "Άλφα Γραφικές Τέχνες",
  "Βήτα Γραφικές Τέχνες",
] as const
const [LODZ, BRASOV, SALONIKA, PLOVDIV, LUBLIN, ALFA, VITA] = NAMES
const slugOf = (i: number) => `${PREFIX}-${i}`
// Each with the spellings that must find it: its letters typed, and left out.
const ACCENTED: [name: string, spellings: string[]][] = [
  ["Gyűrű Nyomda Hőerő", ["Gyűrű", "gyuru", "GYŰRŰ", "Hőerő", "hoero"]],
  ["Tiskara Đakovo", ["Đakovo", "dakovo", "ĐAKOVO"]],
  ["Stamperija Ħal Ġużè Żurrieq", ["Ħal Ġużè", "hal guze", "Żurrieq", "zurrieq"]],
  ["Προϊόντα Χαρτιού Μαΐου", ["Προϊόντα", "προιοντα", "ΠΡΟΪΌΝΤΑ", "Μαΐου", "μαιου"]],
  ["Ёлка Йод Печатня", ["Ёлка", "елка", "ЁЛКА", "Йод", "иод"]],
]
let editor: Actor

const cleanup = async () => {
  const shops = `select id from public.shops where slug like '${PREFIX}-%' or id in
    (select shop_id from public.submissions where context = '${PREFIX}' and shop_id is not null)
    or import_batch_id in (select b.id from public.import_batches b join public.sources s on s.id = b.source_id
                           where s.name = '${PREFIX}')`
  const ids = (await db.asAdmin<{ id: string }>(shops)).map((s) => s.id)
  await db.asAdmin("delete from public.submissions where context = $1", [PREFIX])
  await db.asAdmin("delete from public.shops where id = any($1::uuid[])", [ids])
  await db.asAdmin("delete from public.nomination_requests")
}

beforeAll(async () => {
  await cleanup()
  editor = await staffAccount(db, PREFIX)
  for (const [i, name] of [...NAMES, ...ACCENTED.map(([n]) => n)].entries())
    await db.asAdmin(
      `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
       values ($1, $2, $3, 'city', 'published', true)`,
      [slugOf(i), name, GHENT],
    )
})
afterAll(async () => {
  await cleanup()
  await db.asAdmin("delete from auth.session where token like $1", [`${PREFIX}-%`])
  await removeStaffAccounts(db)
  await db.end()
})

/** The names the Explore link `?q=` lists, among this file's shops. */
async function found(q: string) {
  const { value } = await withPlaces(db.pools.public, (places) =>
    parseQuery({ q, within: "all" }, places, NO_FACETS),
  )
  const page = await searchShops(searchFor(value.query))
  return page.shops.filter((s) => s.slug.startsWith(PREFIX)).map((s) => s.name)
}

describe("search finds a name by its own and its accent-free spelling", () => {
  it.each([
    [LODZ, ["lodz", "Łódź", "drukarnia łódź", "DRUKARNIA LODZ"]],
    [BRASOV, ["brasov", "Brașov", "tipografia brasov"]],
    [SALONIKA, ["τυπογραφειο", "ΤΥΠΟΓΡΑΦΕΊΟ", "Θεσσαλονίκης", "θεσσαλονικης"]],
    [PLOVDIV, ["печатница", "Пловдив", "ПЕЧАТНИЦА ПЛОВДИВ"]],
  ])("%s", async (name, spellings) => {
    for (const q of spellings) {
      const names = await found(q)
      expect(names, q).toContain(name)
      // Only this script's shop: the other three demo names never come along.
      for (const other of [LODZ, BRASOV, SALONIKA, PLOVDIV].filter((n) => n !== name))
        expect(names, q).not.toContain(other)
    }
  })
})

describe("accents typed or left out find the same name", () => {
  it.each(ACCENTED)("%s", async (name, spellings) => {
    for (const q of spellings) expect(await found(q), q).toContain(name)
  })
})

describe("names order as letters", () => {
  // "Drukarnia Lodz" before "Drukarnia Lublin" (ł reads as l); then Latin, Greek (α before β before τ), Cyrillic.
  const expected = [LODZ, LUBLIN, BRASOV, ALFA, VITA, SALONIKA, PLOVDIV]

  it("in name order, page by page through the cursor a link carries", async () => {
    const seen: string[] = []
    let cursor: ReturnType<typeof decodeCursor> | undefined
    for (let page = 0; page < 200; page++) {
      const result = await searchShops({
        radiusKm: null,
        sort: "name",
        pageSize: 1,
        ...(cursor && { cursor }),
      })
      seen.push(
        ...result.shops
          .filter((s) => s.slug.startsWith(PREFIX) && expected.some((n) => n === s.name))
          .map((s) => s.name),
      )
      if (!result.next) break
      cursor = decodeCursor(encodeCursor(result.next))
      expect(cursor, `page ${page}`).toEqual(result.next)
    }
    expect(seen).toEqual(expected)
  })
})

const nomination = (name: string): NominationInput => ({
  name,
  country: "",
  place: "Gent",
  website: "",
  identification: "A labelled test shop near the station.",
  context: PREFIX,
  email: "",
  notify: false,
  confirmed: "",
  trap: "",
})
const deps: NominationDeps = {
  db: app,
  publicDb: db.pools.public,
  transport: new FakeTransport(),
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
}
let ipCounter = 0
const ip = () => `198.51.100.${++ipCounter}`

/** Nominated by a visitor and approved by an editor: the draft's slug. */
async function approvedSlug(name: string) {
  expect((await submitNomination(nomination(name), ip(), deps)).status).toBe("received")
  const [row] = await db.asAdmin<{ id: string }>(
    "select id from public.submissions where context = $1 and shop_name = $2",
    [PREFIX, name],
  )
  const decided = await decideSubmission(app, editor, row!.id, "approved", "A labelled test", "")
  expect(decided.outcome).toBe("done")
  const [shop] = await db.asAdmin<{ id: string; slug: string }>(
    "select id, slug from public.shops where id = $1",
    [decided.shop],
  )
  return shop!
}
const withoutNumber = (slug: string) => slug.replace(/-\d+$/, "")

describe("slugs are readable ASCII, transliterated", () => {
  it.each([
    ["Εκτυπώσεις Πάτρας", "ektyposeis-patras"],
    ["Ευρώπη Ουρανός Αυγή", "europi-ouranos-augi"],
    ["Печатница Варна", "pechatnitsa-varna"],
    ["Йордан Щъркел Ябълка", "yordan-shtarkel-yabalka"],
    ["Друкарня Їжак Єва", "drukarnya-yizhak-yeva"],
    ["Штампарија Ђурђевић Љубо", "shtamparija-djurdjevic-ljubo"],
    ["Drukarnia Świdnica Żółć", "drukarnia-swidnica-zolc"],
    ["Tipografia Târgu Mureș", "tipografia-targu-mures"],
    ["Ħaż-Żebbuġ Stamperija", "haz-zebbug-stamperija"],
  ])("a nomination of %s becomes %s", async (name, slug) => {
    expect(withoutNumber((await approvedSlug(name)).slug)).toBe(slug)
  })

  it("a rename and a catalogue import transliterate the same way", async () => {
    const { id, slug } = await approvedSlug("Demo Rename Before 07")
    const renamed = await renameListing(
      app,
      editor,
      id,
      slug,
      "Печатница Бургас",
      "A labelled test",
    )
    expect(renamed).toMatchObject({ outcome: "done" })
    expect(withoutNumber(renamed.slug!)).toBe("pechatnitsa-burgas")

    const bytes = new TextEncoder().encode(
      "name,place,postal_code,website,email,phone,description,lat,lng,capabilities\n" +
        "Γραφικές Τέχνες Βόλου,Ghent,9000,,,,,,,\n",
    )
    const context: ImportContext = { publicDb: db.pools.public, terms: new Map() }
    const preview = (await previewImport(app, editor, bytes, () => null, context)) as Preview
    const applied = await applyImport(
      app,
      editor,
      {
        bytes,
        fileSha256: createHash("sha256").update(bytes).digest("hex"),
        chosen: () => null,
        source: {
          name: PREFIX,
          type: "other",
          url: null,
          licence: "Test fixtures",
          acquisition: "Written for the tests",
          captured: "2026-11-01",
          attribution: "Print Shop Atlas tests",
          allowedUse: "Labelled synthetic rows, written for these tests.",
        },
        decisions: {},
        checkedAt: preview.checkedAt,
        checkedMapping: JSON.stringify(preview.mapping),
      },
      context,
    )
    const [imported] = await db.asAdmin<{ slug: string }>(
      "select slug from public.shops where import_batch_id = $1",
      [(applied as { batch: string }).batch],
    )
    expect(withoutNumber(imported!.slug)).toBe("grafikes-technes-volou")
  })
})

describe("a Greek or Cyrillic name is compared like any other", () => {
  it("a nomination hints the published listing of the same name, written without accents", async () => {
    for (const [typed, listed] of [
      ["ΤΥΠΟΓΡΑΦΕΙΟ ΘΕΣΣΑΛΟΝΙΚΗΣ", 2],
      ["печатница пловдив", 3],
    ] as const) {
      const state = await submitNomination(nomination(typed), ip(), deps)
      expect(state, typed).toMatchObject({ status: "duplicate", shop: { slug: slugOf(listed) } })
    }
  })
})
