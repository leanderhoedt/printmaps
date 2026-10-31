import { createClient } from "@supabase/supabase-js"
import { afterAll, beforeEach, describe, expect, it } from "vitest"

import type { Database } from "../../lib/db/types"
import { FakeTransport } from "../../lib/mail/transport"
import { submitNomination, type NominationDeps, type NominationInput } from "../../lib/nominations"

// Ticket 26 (FR-020/AM-17, FR-022, FR-023, FR-049, D-024, D-040; TEST-SEAMS S2) against the local stack: validation
// linked to fields, the website optional, the honeypot, the per-IP limit with a cooldown, duplicates (published hint,
// pending linked), the separate unchecked consent, and nothing readable by the public. Rows made here are deleted.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const anon = createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)
const GHENT = "a0000000-0000-4000-8000-000000000001"

const blank: NominationInput = {
  name: "",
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
  db: service,
  publicDb: anon,
  transport,
  hmacSecret: process.env.ABUSE_HMAC_SECRET,
})
let ipCounter = 0
const ip = () => `203.0.113.${++ipCounter}` // a fresh client for every test, so no test shares the limit
const stored = async (name: string) =>
  (await service.from("submissions").select("*").eq("shop_name", name)).data ?? []

beforeEach(async () => {
  await service.from("nomination_requests").delete().neq("key_hash", "")
})
afterAll(async () => {
  await service.from("submissions").delete().like("shop_name", "Demo Nominated%")
  await service.from("nomination_requests").delete().neq("key_hash", "")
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
    const { data: events } = await service
      .from("audit_events")
      .select("actor, details")
      .eq("action", "submission.created")
      .contains("details", { submission_id: bare!.id })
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
    const direct = await service.from("submissions").insert({
      shop_name: "Demo Nominated Direct",
      name_key: "demo nominated direct",
      place_id: GHENT,
      website: "http://127.0.0.1/",
    })
    expect(direct.error?.code).toBe("23514")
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
    expect(state.status === "invalid" && state.errors.place).toMatch(/Did you mean: Brussels\./)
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
    const { data } = await service.from("nomination_requests").select("key_hash")
    for (const { key_hash } of data!) expect(key_hash).toMatch(/^[0-9a-f]{64}$/) // a fingerprint, never the IP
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
    await service.from("submissions").delete().eq("shop_name", "Demo Print House 01")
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
    await service
      .from("submissions")
      .delete()
      .in("shop_name", ["Demo Draft 17", "Demo Suppressed 15"])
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
    const rows = (
      await service
        .from("submissions")
        .select("id, identification, possible_duplicate_of")
        .eq("name_key", first.name.toLowerCase())
        .order("created_at")
    ).data!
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
      (await service.from("consents").select("id").eq("submission_id", quietRow!.id)).data,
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
    const { data: consent } = await service
      .from("consents")
      .select("purpose, email")
      .eq("submission_id", askedRow!.id)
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

  it("keeps nominations, consents and the limit private: no public role can read or write them", async () => {
    // Anonymous, and signed in as an account without roles (a fixture stranger), D-037.
    const link = await service.auth.admin.generateLink({
      type: "magiclink",
      email: "u-stranger@fixtures.example.test",
    })
    const signedIn = createClient<Database>(
      API_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      options,
    )
    const session = await signedIn.auth.verifyOtp({
      token_hash: link.data.properties!.hashed_token,
      type: "magiclink",
    })
    expect(session.error).toBeNull()
    for (const [who, db] of [
      ["anon", anon],
      ["authenticated", signedIn],
    ] as const)
      for (const table of ["submissions", "consents", "nomination_requests"] as const) {
        expect((await db.from(table).select("*")).error?.code, `${who} ${table}`).toBe("42501")
        expect((await db.from(table).insert({} as never)).error?.code, `${who} ${table}`).toBe(
          "42501",
        )
      }
    for (const db of [anon, signedIn])
      expect((await db.rpc("take_nomination_slot", { key: "0".repeat(64) })).error).not.toBeNull()
  })
})
