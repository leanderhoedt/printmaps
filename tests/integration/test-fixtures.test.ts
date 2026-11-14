import { afterAll, describe, expect, it } from "vitest"

import { staffMediaQueue } from "../../lib/media/assets"
import { testDb } from "../support/db"
import {
  removeStaffAccounts,
  runPrefix,
  staffAccount,
  staffSession,
} from "../support/staff-session"

// The test fixtures' own safeguards (the full integration run of 2026-11-13: a test's cleanup deleted the seeded
// admin's TOTP factor, the staff-MFA test then found none, and a later step-up wrote a placeholder in its place). Tests
// use accounts of their own for anything stepped up; the seeded accounts' security fixtures are never touched.
const db = testDb()
const PREFIX = runPrefix("fixtures")
const ADMIN = "c0000000-0000-4000-8000-000000000001"
const EDITOR = "c0000000-0000-4000-8000-000000000002"
const factorOf = async (user: string) =>
  (
    await db.asAdmin<{ secret: string; registered: string | null }>(
      "select secret_ciphertext as secret, registered_at::text as registered from public.staff_factors where user_id = $1",
      [user],
    )
  )[0]

afterAll(async () => {
  await removeStaffAccounts(db)
  await db.asAdmin("delete from auth.session where token like $1", [`${PREFIX}-%`])
  await db.end()
})

describe("test fixtures", () => {
  it("a seeded account gets a session without a step-up only; its factor is never created or changed", async () => {
    const [admin, editor] = [await factorOf(ADMIN), await factorOf(EDITOR)]
    expect(admin?.secret.startsWith("v1.")).toBe(true) // the sealed fixture secret (scripts/db.ts)
    await expect(staffSession(db, PREFIX, ADMIN)).rejects.toThrow(/own account/)
    await expect(staffSession(db, PREFIX, EDITOR)).rejects.toThrow(/own account/)
    await staffSession(db, PREFIX, ADMIN, { stepUp: false })
    expect([await factorOf(ADMIN), await factorOf(EDITOR)]).toEqual([admin, editor])
  })

  it("a step-up never takes over a factor no test made", async () => {
    const someone = await staffAccount(db, PREFIX, "editor", { stepUp: false })
    await db.asAdmin(
      "insert into public.staff_factors (user_id, secret_ciphertext, registered_at) values ($1, 'v1.real', now())",
      [someone.userId],
    )
    await expect(staffSession(db, PREFIX, someone.userId)).rejects.toThrow(/no test made/)
    expect((await factorOf(someone.userId))?.secret).toBe("v1.real")
  })

  it("two runs never share an account or a factor: one run's cleanup leaves the other's step-up working", async () => {
    const mine = await staffAccount(db, PREFIX)
    const theirs = await staffAccount(db, runPrefix("fixtures-other"))
    // Before, both took the seeded editor and its one factor row; one run's cleanup then removed the other's.
    expect(mine.userId).not.toBe(theirs.userId)
    const factors = await db.asAdmin<{ id: string }>(
      "select id from public.staff_factors where user_id = any ($1)",
      [[mine.userId, theirs.userId]],
    )
    expect(new Set(factors.map((f) => f.id)).size).toBe(2)
    // The other run ends and deletes its account, as removeStaffAccounts does.
    await db.asAdmin('delete from auth."user" where id = $1', [theirs.userId])
    expect(await staffMediaQueue(db.pools.app, mine)).not.toBeNull()
    expect(await staffMediaQueue(db.pools.app, theirs)).toBeNull()
  })

  it("removing this file's accounts takes their roles, factors and sessions, and nothing seeded", async () => {
    const before = await factorOf(ADMIN)
    const extra = await staffAccount(db, PREFIX, "admin")
    await removeStaffAccounts(db)
    for (const table of ["role_assignments", "staff_factors", "staff_step_ups"])
      expect(
        await db.asAdmin(`select from public.${table} where user_id = $1`, [extra.userId]),
      ).toEqual([])
    expect(
      await db.asAdmin('select from auth.session where "userId" = $1', [extra.userId]),
    ).toEqual([])
    expect(await factorOf(ADMIN)).toEqual(before)
  })
})
