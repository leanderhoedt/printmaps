import postgres from "postgres"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { readStaffSession } from "../../lib/auth/staff"
import { changeRole, listRoles } from "../../scripts/roles"
import { signIn, testAuth } from "../support/auth"
import { testDb } from "../support/db"
import { removeStaffAccounts, runPrefix, staffUser } from "../support/staff-session"

// Ticket 10 on the Neon schema and Better Auth (tickets 81, 83; TEST-SEAMS S4, FR-053.1–2, scenario 5, D-037,
// ADR-0008). There is no database API for browsers: a signed-in account has no database identity of its own, so the
// boundary is the two app login roles (atlas_public for pages, atlas_app for the server's writes), the operator role
// for roles and memberships, and the server's checks. Grants and RLS are pinned in db/tests/; here, through real
// connections and real sessions.
const db = testDb()
const { auth, end } = testAuth()
const operator = postgres(process.env.DATABASE_URL_OPERATOR!, { max: 1, onnotice: () => {} })

// The refused writes aim at an account that does not exist: had a grant regressed, they still would not touch a seeded
// account (a forged session for the fixture admin, its deletion with its factor).
const NOBODY = "c0ffee00-0000-4000-8000-000000000000"
const D01 = "d0000000-0000-4000-8000-000000000001"

// FR-053's role changes use an account of this file's own (no role), never a seeded one: a run's grant or rename
// would show in another run's checks of the seeded stranger.
let stranger = { userId: "", email: "" }
beforeAll(async () => {
  stranger = await staffUser(db, runPrefix("t10"), null)
})

afterAll(async () => {
  await removeStaffAccounts(db) // its role assignments and name go with it
  await operator.end()
  await end()
  await db.end()
})

// Each table with a column to write. The app role may write its own tables (rate limits, nominations, audit events,
// sessions, staff factors), so those are not here; their exact grants are pinned in db/tests/public_access.test.sql.
const WRITABLE_BY_NO_APP_ROLE = {
  shops: "name",
  shop_capabilities: "term_id",
  places: "name_en",
  sources: "name",
  taxonomy_terms: "label",
  taxonomy_groups: "label",
  coverage_areas: "country",
  role_assignments: "granted_by",
  shop_memberships: "granted_by",
} as const

describe("S4: no app role writes a listing, reference or authorisation table", () => {
  for (const who of ["asPublic", "asApp"] as const)
    it(`${who === "asPublic" ? "atlas_public" : "atlas_app"}: every insert, update and delete is refused`, async () => {
      for (const [table, column] of Object.entries(WRITABLE_BY_NO_APP_ROLE))
        for (const sql of [
          `insert into public.${table} (${column}) values ('x')`,
          `update public.${table} set ${column} = 'x'`,
          `delete from public.${table}`,
        ])
          await expect(db[who](sql), sql).rejects.toMatchObject({ code: "42501" })
      for (const sql of [
        "update public.audit_events set action = 'x'",
        "delete from public.audit_events",
      ])
        await expect(db[who](sql), sql).rejects.toMatchObject({ code: "42501" })
    }, 30_000) // 29 round trips: seconds against a hosted branch (ticket 88)

  it("scenario 5: no request path lets a stranger or the shop's owner change a shop", async () => {
    // The app's own roles cannot (above), and no endpoint exposes the database (tests/e2e/sign-in.spec.ts checks
    // that /rest/v1 and Better Auth's paths are not served). The listing is unchanged.
    const [before] = await db.asAdmin("select * from public.shops where id = $1", [D01])
    await expect(
      db.asApp("update public.shops set name = 'Taken over' where id = $1", [D01]),
    ).rejects.toMatchObject({ code: "42501" })
    expect((await db.asAdmin("select * from public.shops where id = $1", [D01]))[0]).toEqual(before)
  })
})

describe("S4: only Better Auth's own role writes sign-in state (owner §5, ADR-0008)", () => {
  const session = `insert into auth.session ("expiresAt", token, "userId") values (now() + interval '1 day', 'forged', '${NOBODY}')`
  const token = `insert into auth.verification (identifier, value, "expiresAt") values ('forged', '{}', now() + interval '1 hour')`
  const account = `insert into auth."user" (email) values ('forged@fixtures.example.test')`

  it("atlas_public and atlas_app cannot read or write accounts, sessions or sign-in tokens", async () => {
    for (const who of ["asPublic", "asApp"] as const) {
      for (const sql of [
        session,
        token,
        account,
        "select * from auth.session",
        'select * from auth."user"',
      ])
        await expect(db[who](sql), `${who}: ${sql}`).rejects.toMatchObject({ code: "42501" })
    }
  })

  it("atlas_auth reads and writes only Better Auth's tables, never roles, factors, step-ups or the audit log", async () => {
    for (const table of [
      "role_assignments",
      "shop_memberships",
      "staff_factors",
      "staff_step_ups",
      "audit_events",
      "shops",
    ])
      await expect(db.asAuth(`select * from public.${table} limit 1`), table).rejects.toMatchObject(
        {
          code: "42501",
        },
      )
    await expect(
      db.asAuth(`delete from auth."user" where id = $1`, [NOBODY]),
    ).rejects.toMatchObject({
      code: "42501",
    })
  })
})

describe("S4: roles are read for the verified account only; the audit log is closed to the app", () => {
  it("each signed-in account's staff decision comes from its own role assignments", async () => {
    // Read only: each session is signed out again, so the seeded accounts keep no session of this run.
    const read = async (email: string) => {
      const headers = await signIn(auth, email)
      const { status } = (await readStaffSession(auth, db.pools.app, headers)).access
      await auth.api.signOut({ headers })
      return status
    }
    expect(await read("u-stranger@fixtures.example.test")).toBe("no_role")
    expect(await read("u-editor@fixtures.example.test")).toBe("needs_mfa")
    expect(await read("u-admin@fixtures.example.test")).toBe("needs_mfa")
  })

  it("the audit log is readable by neither app role", async () => {
    for (const who of ["asPublic", "asApp"] as const)
      await expect(db[who]("select * from public.audit_events limit 1")).rejects.toMatchObject({
        code: "42501",
      })
  })

  it("public reads never return unpublished rows or private columns", async () => {
    const rows = await db.asPublic<{ slug: string }>("select slug from public.public_shops")
    expect(rows.map((r) => r.slug)).not.toContain("demo-draft-17")
    await expect(db.asPublic("select location from public.shops")).rejects.toMatchObject({
      code: "42501",
    })
  })
})

describe("FR-053: roles come only from role_assignments, changed only by the operator", () => {
  it("an account's own profile fields saying admin confer nothing", async () => {
    await db.asAdmin(`update auth."user" set name = 'admin' where id = $1`, [stranger.userId])
    const headers = await signIn(auth, stranger.email)
    expect((await auth.api.getSession({ headers }))?.user.name).toBe("admin")
    expect((await readStaffSession(auth, db.pools.app, headers)).access.status).toBe("no_role")
  })

  it("the app role, which handles requests, cannot write role assignments", async () => {
    await expect(
      db.asApp(
        "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'admin', 'x')",
        [stranger.userId],
      ),
    ).rejects.toMatchObject({ code: "42501" })
  })

  it("the CLI grants and revokes a role as atlas_operator, and each change writes an audit event", async () => {
    const [{ max: since }] = await db.asAdmin<{ max: number }>(
      "select coalesce(max(id), 0)::int as max from public.audit_events",
    )
    await changeRole(operator, "grant", stranger.email.toUpperCase(), "editor", "test")
    expect(
      (await listRoles(operator)).some((r) => r.email === stranger.email && r.role === "editor"),
    ).toBe(true)
    await changeRole(operator, "revoke", stranger.email, "editor", "test")
    const events = await db.asAdmin<{
      actor: string
      action: string
      subject_user: string
      details: { role: string }
      db_role: string
    }>(
      `select actor, action, subject_user, details, db_role from public.audit_events
       where id > $1 and subject_user = $2 order by id`,
      [since, stranger.userId],
    )
    expect(
      events.map((e) => [e.actor, e.action, e.subject_user, e.details.role, e.db_role]),
    ).toEqual([
      ["test", "role.granted", stranger.userId, "editor", "atlas_operator"],
      ["test", "role.revoked", stranger.userId, "editor", "atlas_operator"],
    ])
    await expect(
      changeRole(operator, "grant", "nobody@fixtures.example.test", "editor", "test"),
    ).rejects.toThrow(/No account uses/)
    await expect(
      changeRole(operator, "grant", stranger.email, "owner" as never, "test"),
    ).rejects.toThrow(/Unknown role/)
  })
})
