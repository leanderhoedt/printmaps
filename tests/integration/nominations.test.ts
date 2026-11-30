import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { FakeTransport } from "../../lib/mail/transport"
import { submitNomination, type NominationDeps, type NominationInput } from "../../lib/nominations"
import { testDb } from "../support/db"

// Ticket 26 (FR-020/AM-17, FR-022, FR-023, FR-049, D-024, D-040; TEST-SEAMS S2) on the Neon schema (ticket 82): validation
// linked to fields, the website optional, the honeypot, the per-IP limit with a cooldown, duplicates (published hint,
// pending linked), the separate unchecked consent, and nothing readable by the public. Rows made here are deleted.
const db = testDb()
const GHENT = "a0000000-0000-4000-8000-000000000001"

const blank: NominationInput = {
  name: "",
  country: "",
  place: "",
  website: "",
  identification: "",
  context: "",
  email: "",
  notify: false,
  confirmed: "",
  trap: "",
}
const input = (fields: Partial<NominationInput>): NominationInput => ({
  ...blank,
  name: `Demo Nominated ${Math.random().toString(36).slice(2, 8)}`,
  place: "Gent",
  ...fields,
})
const deps = (transport = new FakeTransport()): NominationDeps => ({
  db: db.pools.app,
  publicDb: db.pools.public,
  transport,
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
let ipCounter = 0
const ip = () => `203.0.113.${++ipCounter}` // a fresh client for every test, so no test shares the limit
const stored = (name: string) =>
  db.asAdmin<Record<string, unknown> & { id: string; hinted_shop_id: string | null }>(
    "select * from public.submissions where shop_name = $1",
    [name],
  )

beforeEach(async () => {
  await db.asAdmin("delete from public.nomination_requests")
})
afterAll(async () => {
  await db.asAdmin("delete from public.submissions where trim(shop_name) ilike 'Demo Nominated%'")
  await db.asAdmin("delete from public.nomination_requests")
  await db.end()
})

describe("nominating a shop", () => {
  it("accepts a nomination with a website, and one without a website but with identifying details", async () => {
    const withSite = input({ website: "https://demo-nominated.example/" })
    expect(await submitNomination(withSite, ip(), deps())).toEqual({
      status: "received",
      shopName: withSite.name,
    })
    const [row] = await stored(withSite.name)
    expect(row).toMatchObject({
      status: "pending",
      place_id: GHENT,
      website: "https://demo-nominated.example/",
    })

    const withoutSite = input({ identification: "Near the station, prints risograph posters." })
    expect((await submitNomination(withoutSite, ip(), deps())).status).toBe("received")
    const [bare] = await stored(withoutSite.name)
    expect(bare).toMatchObject({ website: null })
    // S2: an audit event, with no submitter details.
    const events = await db.asAdmin(
      `select actor, details from public.audit_events
       where action = 'submission.created' and details @> $1`,
      [{ submission_id: bare!.id }],
    )
    expect(events).toEqual([{ actor: "public", details: { submission_id: bare!.id } }])
  })

  it("rejects a nomination with neither, with the error on the identification field", async () => {
    const state = await submitNomination(input({ identification: "short" }), ip(), deps())
    expect(state.status).toBe("invalid")
    expect(state.status === "invalid" && Object.keys(state.errors)).toEqual(["identification"])
  })

  it("rejects javascript:, non-http(s), IP literal and internal addresses, and keeps the visitor's input", async () => {
    for (const website of [
      "javascript:alert(1)",
      "ftp://shop.example",
      "https://localhost",
      "http://localhost./",
      "https://intranet/",
      "https://user:pw@shop.example",
      "http://127.0.0.1",
      "http://0x7f.1",
      "http://2130706433",
      "http://169.254.169.254/latest/meta-data",
      "http://10.0.0.1:8080/admin",
      "http://[::1]/",
      "https://printer.localhost/",
      "http://metadata.google.internal/",
      "https://shop.local",
    ]) {
      const state = await submitNomination(
        input({ website, identification: "x".repeat(20) }),
        ip(),
        deps(),
      )
      expect(state.status === "invalid" && state.errors.website, website).toBeTruthy()
      expect(state.status === "invalid" && state.input.website, website).toBe(website)
    }
  })

  it("counts characters as the database does, so a valid form never fails on a table check", async () => {
    for (const name of ["!!", "😀"]) {
      const state = await submitNomination(
        input({ name, identification: "x".repeat(20) }),
        ip(),
        deps(),
      )
      expect(state.status === "invalid" && Object.keys(state.errors), name).toEqual(["name"])
    }
    const emoji = await submitNomination(input({ identification: "😀".repeat(5) }), ip(), deps())
    expect(emoji.status === "invalid" && Object.keys(emoji.errors)).toEqual(["identification"])
    // The table refuses an IP literal too, whoever writes it.
    await expect(
      db.asAdmin(
        `insert into public.submissions (shop_name, name_key, place_id, website)
         values ('Demo Nominated Direct', 'demo nominated direct', $1, 'http://127.0.0.1/')`,
        [GHENT],
      ),
    ).rejects.toMatchObject({ code: "23514" })
  })

  it("resolves the city through the gazetteer, and suggests places for an ambiguous one", async () => {
    expect(
      (
        await submitNomination(
          input({ place: "Nowhere", identification: "x".repeat(20) }),
          ip(),
          deps(),
        )
      ).status,
    ).toBe("invalid")
    const state = await submitNomination(
      input({ place: "Bru", identification: "x".repeat(20) }),
      ip(),
      deps(),
    )
    expect(state.status === "invalid" && state.errors.place).toMatch(
      /Did you mean: Brussels, Brussels-Capital Region, Belgium\./, // where it is (geo-expansion ticket 03)
    )
  })

  // Geo-expansion ticket 08 (ADR-0012 §6; ticket 03's review): a country sharing a postal code with Belgium, so a bare
  // 1000 names two places until the visitor says the country. A labelled `g08-` fixture place, deleted after.
  describe("with a country that shares a postal code", () => {
    let added = 0
    beforeAll(async () => {
      added = (
        await db.asAdmin(
          `insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
           values ('BG', 'Bulgaria', 'place', '^[0-9]{4}$', '359', '{place}, {postal} · {country}')
           on conflict (code) do nothing returning code`,
        )
      ).length
      await db.asAdmin("delete from public.places where slug = 'g08-sofia'")
      await db.asAdmin(
        `insert into public.places (slug, country, name_en, official_names, population, postal_codes, municipality,
                                    reference_point, land_area_km2, source_id)
         values ('g08-sofia', 'BG', 'Sofia', '{"bg": "София"}', 1290000, '{1000}', 'Sofia',
                 'SRID=4326;POINT(23.32 42.7)', 10, 'b0000000-0000-4000-8000-000000000002')`,
      )
    })
    afterAll(async () => {
      await db.asAdmin(
        "delete from public.submissions where trim(shop_name) ilike 'Demo Nominated%'",
      )
      await db.asAdmin("delete from public.places where slug = 'g08-sofia'")
      if (added) await db.asAdmin("delete from public.countries where code = 'BG'")
    })
    const send = async (fields: Partial<NominationInput>) => {
      const nomination = input({ identification: "x".repeat(20), ...fields })
      const state = await submitNomination(nomination, ip(), deps())
      const [row] = await db.asAdmin<{ slug: string }>(
        `select p.slug from public.submissions s join public.places p on p.id = s.place_id
         where s.shop_name = $1`,
        [nomination.name],
      )
      return { state, place: row?.slug }
    }

    it("without a country, lists the shared code's places with their countries", async () => {
      const { state } = await send({ place: "1000" })
      expect(state.status === "invalid" && state.errors.place).toMatch(
        /Sofia, Bulgaria.*Brussels, Brussels-Capital Region, Belgium/,
      )
    })

    it("with a country, the code names that country's one place", async () => {
      expect((await send({ place: "1000", country: "BE" })).place).toBe("brussels")
      expect((await send({ place: "1000", country: "BG" })).place).toBe("g08-sofia")
    })

    it("with a country, a name is read there too, and a place not there names the country", async () => {
      expect((await send({ place: "Gand", country: "BE" })).place).toBe("ghent")
      const { state } = await send({ place: "Gent", country: "NL" })
      expect(state.status === "invalid" && state.errors.place).toBe(
        "We couldn't find that place in the chosen country, Netherlands. Check the country, or try the postcode.",
      )
      // A partial name is still suggested, from that country only.
      const partial = await send({ place: "Bru", country: "BG" })
      expect(partial.state.status === "invalid" && partial.state.errors.place).not.toMatch(
        /Brussels/,
      )
    })
  })

  it("lets a bot that fills the honeypot believe it succeeded, and stores nothing", async () => {
    const bot = input({ website: "https://demo-nominated.example/", trap: "+32 9 000 00 00" })
    expect((await submitNomination(bot, ip(), deps())).status).toBe("received")
    expect(await stored(bot.name)).toEqual([])
  })

  it("limits each client to 5 nominations an hour, with a human-readable cooldown", async () => {
    const client = ip()
    for (let i = 0; i < 5; i++)
      expect(
        (await submitNomination(input({ identification: "x".repeat(20) }), client, deps())).status,
      ).toBe("received")
    const limited = await submitNomination(
      input({ identification: "x".repeat(20) }),
      client,
      deps(),
    )
    expect(limited).toMatchObject({ status: "rate_limited", minutes: 60 })
    const data = await db.asAdmin<{ key_hash: string }>(
      "select key_hash from public.nomination_requests",
    )
    for (const { key_hash } of data) expect(key_hash).toMatch(/^[0-9a-f]{64}$/) // a fingerprint, never the IP
  })

  it("hints at a published listing with the same name, and sends only after the visitor confirms", async () => {
    const same = input({ name: "Demo Print House 01", identification: "x".repeat(20) })
    const hint = await submitNomination(same, ip(), deps())
    expect(hint).toMatchObject({
      status: "duplicate",
      shop: { name: "Demo Print House 01", slug: "demo-print-house-01" },
    })
    expect(await stored("Demo Print House 01")).toEqual([])
    // Confirming a different listing than the one now matched shows the hint again.
    expect(
      (await submitNomination({ ...same, confirmed: "demo-print-hub-09" }, ip(), deps())).status,
    ).toBe("duplicate")
    // A deliberate send goes through, and the editor sees which listing the hint named (FR-022).
    const sent = await submitNomination({ ...same, confirmed: "demo-print-house-01" }, ip(), deps())
    expect(sent.status).toBe("received")
    const [row] = await stored("Demo Print House 01")
    expect(row!.hinted_shop_id).toBe("d0000000-0000-4000-8000-000000000001")
    await db.asAdmin("delete from public.submissions where shop_name = 'Demo Print House 01'")
  })

  it("never names an unpublished listing in the hint", async () => {
    for (const name of ["Demo Draft 17", "Demo Suppressed 15"]) {
      const state = await submitNomination(
        input({ name, identification: "x".repeat(20) }),
        ip(),
        deps(),
      )
      expect(state.status, name).toBe("received")
    }
    await db.asAdmin(
      "delete from public.submissions where shop_name in ('Demo Draft 17', 'Demo Suppressed 15')",
    )
  })

  it("links an identical pending suggestion to the first one, keeping both, for an editor to decide", async () => {
    const first = input({ identification: "Near the station; prints posters." })
    await submitNomination(first, ip(), deps())
    await submitNomination(
      {
        ...first,
        name: ` ${first.name.toUpperCase()} `,
        identification: "On the market square; a different shop?",
      },
      ip(),
      deps(),
    )
    const rows = await db.asAdmin<{
      id: string
      identification: string
      possible_duplicate_of: string
    }>(
      `select id, identification, possible_duplicate_of from public.submissions
       where name_key = $1 order by created_at`,
      [first.name.toLowerCase()],
    )
    expect(rows).toHaveLength(2)
    expect(rows[1]!.possible_duplicate_of).toBe(rows[0]!.id)
    expect(rows.map((r) => r.identification)).toEqual([
      "Near the station; prints posters.",
      "On the market square; a different shop?",
    ])
  })

  it("hints at a published listing with the same website, anywhere", async () => {
    const state = await submitNomination(
      input({
        name: "Demo Nominated Other Name",
        place: "Antwerpen",
        website: "https://www.demo-print-house-01.example/contact",
      }),
      ip(),
      deps(),
    )
    expect(state).toMatchObject({ status: "duplicate", shop: { slug: "demo-print-house-01" } })
  })

  it("stores the notification consent separately, only when ticked, and sends the acknowledgement", async () => {
    const quiet = input({ identification: "x".repeat(20), email: "visitor@example.test" })
    const transport = new FakeTransport()
    await submitNomination(quiet, ip(), deps(transport))
    const [quietRow] = await stored(quiet.name)
    expect(
      await db.asAdmin("select id from public.consents where submission_id = $1", [quietRow!.id]),
    ).toEqual([])
    expect(transport.sent).toEqual([])
    expect(quietRow).not.toHaveProperty("email") // contact details live only in consents

    const asked = input({
      identification: "x".repeat(20),
      email: "Visitor@Example.test",
      notify: true,
    })
    await submitNomination(asked, ip(), deps(transport))
    const [askedRow] = await stored(asked.name)
    const consent = await db.asAdmin(
      "select purpose, email from public.consents where submission_id = $1",
      [askedRow!.id],
    )
    expect(consent).toEqual([{ purpose: "nomination_updates", email: "visitor@example.test" }])
    expect(transport.sent.map((m) => m.subject)).toEqual(["We received your suggestion"])

    // At most 5 acknowledgements an hour to one mailbox (+tags count as one), whatever the client.
    const flood = new FakeTransport()
    for (let i = 0; i < 6; i++)
      expect(
        (
          await submitNomination(
            input({
              identification: "x".repeat(20),
              email: `target+${i}@example.test`,
              notify: true,
            }),
            ip(),
            deps(flood),
          )
        ).status,
      ).toBe("received")
    expect(flood.sent).toHaveLength(5)

    const missing = await submitNomination(
      input({ identification: "x".repeat(20), notify: true }),
      ip(),
      deps(),
    )
    expect(missing.status === "invalid" && missing.errors.email).toBeTruthy()
  })

  it("keeps nominations, consents and the limit private: the public role can neither read nor write them", async () => {
    // Signed-in visitors have no database identity of their own (ADR-0008): every visitor reads as atlas_public.
    for (const table of ["submissions", "consents", "nomination_requests"]) {
      await expect(db.asPublic(`select * from public.${table}`), table).rejects.toMatchObject({
        code: "42501",
      })
      await expect(
        db.asPublic(`insert into public.${table} default values`),
        table,
      ).rejects.toMatchObject({ code: "42501" })
    }
    await expect(
      db.asPublic("select public.take_nomination_slot($1)", ["0".repeat(64)]),
    ).rejects.toMatchObject({ code: "42501" })
    // The app reads only what the duplicate check needs: never the submitter's details or consents.
    await expect(db.asApp("select identification from public.submissions")).rejects.toMatchObject({
      code: "42501",
    })
    await expect(db.asApp("select email from public.consents")).rejects.toMatchObject({
      code: "42501",
    })
  })
})
