import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import postgres from "postgres"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import type { Database } from "../../lib/db/supabase-types"
import { changeRole, listRoles } from "../../scripts/roles"

// Ticket 10 (TEST-SEAMS S4, FR-053.1–2, scenario 5, D-037): the authorisation boundary with real sessions for the
// fixture accounts in supabase/seed.sql. No API role writes any table; each account reads only its own roles and
// memberships; metadata confers nothing; roles change only over the privileged connection, with an audit event.
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const service = createClient<Database>(API_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, options)
const client = () =>
  createClient<Database>(API_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, options)
const sql = postgres(process.env.ROLES_DATABASE_URL!, { max: 1, onnotice: () => {} })

const USERS = {
  admin: "c0000000-0000-4000-8000-000000000001",
  editor: "c0000000-0000-4000-8000-000000000002",
  owner1: "c0000000-0000-4000-8000-000000000003",
  owner2: "c0000000-0000-4000-8000-000000000004",
  stranger: "c0000000-0000-4000-8000-000000000005",
} as const
const D01 = "d0000000-0000-4000-8000-000000000001"
const D05 = "d0000000-0000-4000-8000-000000000005"
type Who = keyof typeof USERS | "anon"
const sessions = {} as Record<Who, SupabaseClient<Database>>

/** A real session for a fixture account, the way owners sign in (one-time link, D-037). */
async function signIn(email: string) {
  const link = await service.auth.admin.generateLink({ type: "magiclink", email })
  if (link.error) throw link.error
  const session = client()
  const { error } = await session.auth.verifyOtp({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
  })
  if (error) throw error
  return session
}

beforeAll(async () => {
  sessions.anon = client()
  for (const who of Object.keys(USERS) as (keyof typeof USERS)[])
    sessions[who] = await signIn(`u-${who}@fixtures.example.test`)
})
afterAll(async () => {
  await sql`delete from public.role_assignments where granted_by = 'test'`
  await sql.end()
})

// Each table with a column to write: an empty update is a no-op in PostgREST, so it could not show a refusal.
const WRITABLE_NOWHERE = {
  shops: "name",
  shop_capabilities: "provision",
  places: "name_en",
  sources: "name",
  taxonomy_terms: "label",
  taxonomy_groups: "label",
  coverage_areas: "country",
  sign_in_requests: "key_hash",
  role_assignments: "granted_by",
  shop_memberships: "granted_by",
  audit_events: "action",
} as const

describe("S4: no API role writes any listing, reference or authorisation table", () => {
  for (const who of ["anon", "stranger", "owner1", "editor", "admin"] as const)
    it(`${who}: every insert, update and delete is refused`, async () => {
      const db = sessions[who]
      for (const [table, column] of Object.entries(WRITABLE_NOWHERE) as [
        keyof typeof WRITABLE_NOWHERE,
        string,
      ][]) {
        const results = [
          await db.from(table).insert({ [column]: "x" } as never),
          await db
            .from(table)
            .update({ [column]: "x" } as never)
            .not(column, "is", null),
          await db.from(table).delete().not(column, "is", null),
        ]
        for (const [i, { error }] of results.entries())
          expect(error?.code, `${who} ${table} #${i}`).toBe("42501")
      }
    })

  it("scenario 5: a stranger cannot modify another owner's shop through a direct API call; neither can its owner", async () => {
    const before = (await service.from("shops").select("*").eq("id", D01).single()).data
    for (const who of ["stranger", "owner1"] as const) {
      const { error } = await sessions[who]
        .from("shops")
        .update({ name: "Taken over" })
        .eq("id", D01)
      expect(error?.code, who).toBe("42501")
      const crafted = await fetch(`${API_URL}/rest/v1/shops?id=eq.${D01}`, {
        method: "PATCH",
        headers: {
          apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          authorization: `Bearer ${(await sessions[who].auth.getSession()).data.session!.access_token}`,
          "content-type": "application/json",
          prefer: "return=representation",
        },
        body: JSON.stringify({ name: "Taken over", listing_status: "published" }),
      })
      expect(crafted.status, who).toBe(403) // PostgREST: permission denied for a signed-in role
    }
    expect((await service.from("shops").select("*").eq("id", D01).single()).data).toEqual(before)
  })
})

describe("S4: each account reads only its own roles and memberships", () => {
  it("roles", async () => {
    const roles = async (who: Who) =>
      (await sessions[who].from("role_assignments").select("user_id, role")).data ?? []
    expect(await roles("admin")).toEqual([{ user_id: USERS.admin, role: "admin" }])
    expect(await roles("editor")).toEqual([{ user_id: USERS.editor, role: "editor" }])
    expect(await roles("stranger")).toEqual([])
    expect((await sessions.anon.from("role_assignments").select("role")).error?.code).toBe("42501")
  })

  it("memberships", async () => {
    const memberships = async (who: Who) =>
      (await sessions[who].from("shop_memberships").select("shop_id, user_id")).data ?? []
    expect(await memberships("owner1")).toEqual([{ shop_id: D01, user_id: USERS.owner1 }])
    expect(await memberships("owner2")).toEqual([{ shop_id: D05, user_id: USERS.owner2 }])
    expect(await memberships("stranger")).toEqual([])
    expect(await memberships("editor")).toEqual([])
  })

  it("the audit log is readable by no API role", async () => {
    for (const who of ["anon", "stranger", "editor", "admin"] as const) {
      const { data, error } = await sessions[who].from("audit_events").select("id")
      expect(error?.code === "42501" || (data ?? []).length === 0, who).toBe(true)
    }
  })

  it("public reads never return unpublished rows or private columns, signed in or not", async () => {
    for (const who of ["anon", "stranger", "owner1", "editor"] as const) {
      const { data } = await sessions[who].from("public_shops").select("slug")
      for (const slug of [
        "demo-draft-17",
        "demo-suppressed-15",
        "demo-archived-16",
        "demo-print-house-01-nl",
      ])
        expect(
          data!.map((s) => s.slug),
          `${who} ${slug}`,
        ).not.toContain(slug)
      expect((await sessions[who].from("shops").select("location")).error?.code, who).toBe("42501")
    }
  })
})

describe("FR-053: roles come only from role_assignments, changed only over the privileged connection", () => {
  it("user or app metadata saying admin confers nothing", async () => {
    await sessions.stranger.auth.updateUser({ data: { role: "admin", roles: ["admin", "editor"] } })
    await service.auth.admin.updateUserById(USERS.stranger, { app_metadata: { role: "admin" } })
    const stranger = await signIn("u-stranger@fixtures.example.test") // a fresh token carries the new metadata
    expect((await stranger.auth.getUser()).data.user?.app_metadata.role).toBe("admin")
    expect((await stranger.from("role_assignments").select("role")).data).toEqual([])
    const { error } = await stranger.from("shops").update({ name: "Taken over" }).eq("id", D01)
    expect(error?.code).toBe("42501")
    await service.auth.admin.updateUserById(USERS.stranger, {
      app_metadata: { role: null },
      user_metadata: { role: null, roles: null },
    })
  })

  it("the service role, which handles requests, cannot write role assignments either", async () => {
    const { error } = await service
      .from("role_assignments")
      .insert({ user_id: USERS.stranger, role: "admin", granted_by: "x" })
    expect(error?.code).toBe("42501")
  })

  it("the CLI grants and revokes a role, and each change writes an audit event", async () => {
    const [{ max: since }] = await sql<
      { max: number }[]
    >`select coalesce(max(id), 0)::int as max from public.audit_events`
    await changeRole(sql, "grant", "U-Stranger@fixtures.example.test", "editor", "test")
    expect(
      (await listRoles(sql)).some(
        (r) => r.email === "u-stranger@fixtures.example.test" && r.role === "editor",
      ),
    ).toBe(true)
    await changeRole(sql, "revoke", "u-stranger@fixtures.example.test", "editor", "test")
    const events = await sql<
      { actor: string; action: string; subject_user: string; details: { role: string } }[]
    >`
      select actor, action, subject_user, details from public.audit_events where id > ${since} order by id`
    expect(events.map((e) => [e.actor, e.action, e.subject_user, e.details.role])).toEqual([
      ["test", "role.granted", USERS.stranger, "editor"],
      ["test", "role.revoked", USERS.stranger, "editor"],
    ])
    await expect(
      changeRole(sql, "grant", "nobody@fixtures.example.test", "editor", "test"),
    ).rejects.toThrow(/No account uses/)
    await expect(
      changeRole(sql, "grant", "u-stranger@fixtures.example.test", "owner" as never, "test"),
    ).rejects.toThrow(/Unknown role/)
  })
})
