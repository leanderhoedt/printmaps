import type { Actor } from "../../lib/listings"
import type { testDb } from "./db"

type Db = ReturnType<typeof testDb>

/**
 * The seeded fixture accounts (db/seed.sql): shared by every test file, the e2e suite and local use, so their security
 * fixtures (the admin's sealed TOTP factor, roles) are never created, changed or deleted by a test. A test gets a
 * session for one of them without a step-up only; anything stepped up uses an account of its own (`staffAccount`).
 */
const SEEDED = /^c0000000-0000-4000-8000-0000000000\d\d$/

/**
 * A Better Auth session for the account, as the migration owner makes it, stepped up with a registered factor unless
 * told otherwise (tickets 25 and 32). Its token starts with `prefix`, so a test file can delete its own sessions. A step-up
 * needs the account's own factor: one is created here and never replaced, so the account must be the test's own.
 */
export async function staffSession(
  db: Db,
  prefix: string,
  userId: string,
  { stepUp = true, registered = true, createdAgo = "1 minute", expiresIn = "1 day" } = {},
): Promise<Actor & { sessionId: string }> {
  if (stepUp && SEEDED.test(userId))
    throw new Error(
      "A stepped-up session needs the test's own account (staffAccount), never a seeded one.",
    )
  const token = `${prefix}-${userId}-${Math.random()}`
  const [s] = await db.asAdmin<{ id: string }>(
    `insert into auth.session ("expiresAt", "createdAt", token, "userId")
     values (now() + $1::interval, now() - $2::interval, $3, $4) returning id`,
    [expiresIn, createdAgo, token, userId],
  )
  if (stepUp) {
    // The account's own factor, made once; a later call reuses it (registered as asked for this session).
    const [f] = await db.asAdmin<{ id: string }>(
      `insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
       values ($1, 'test-factor', case when $2 then now() end)
       on conflict (user_id) do update set registered_at = excluded.registered_at
       where public.staff_factors.secret_ciphertext = 'test-factor'
       returning id`,
      [userId, registered],
    )
    if (!f)
      throw new Error("The account holds a factor no test made; use an account of the test's own.")
    await db.asAdmin(
      "insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)",
      [s!.id, userId, f.id],
    )
  }
  return { userId, sessionToken: token, sessionId: s!.id }
}

/** A verified account, as Better Auth makes one after a confirmed link, with a live session (no step-up). */
export async function verifiedAccount(
  db: Db,
  prefix: string,
  email: string,
): Promise<Actor & { sessionId: string }> {
  const [user] = await db.asAdmin<{ id: string }>(
    `insert into auth."user" (email, "emailVerified") values ($1, true) returning id`,
    [email],
  )
  return staffSession(db, prefix, user!.id, { stepUp: false })
}

/** The accounts this test file made (each file is its own module instance). */
const made: string[] = []

/**
 * Deletes every account this file made (`staffUser`, `staffAccount`): roles, factors, enrolment codes, sessions and
 * step-ups go with them. Also sweeps test accounts a run left more than a day ago (a run killed before its afterAll):
 * only `@staff.tests.example.test` addresses, never a seeded or real account.
 */
export async function removeStaffAccounts(db: Db) {
  await db.asAdmin(
    `delete from auth."user" where id = any ($1)
        or (email like '%@staff.tests.example.test' and "createdAt" < now() - interval '1 day')`,
    [made],
  )
  made.length = 0
}

/** A prefix of this run's own: two runs at once never clean up each other's sessions. */
export const runPrefix = (name: string) =>
  `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

/** An account of the test's own with `role` (none for a stranger), and nothing else: no factor, no session. */
export async function staffUser(
  db: Db,
  prefix: string,
  role: "editor" | "admin" | null = "editor",
) {
  const email = `${prefix}-${role ?? "stranger"}-${Math.random().toString(36).slice(2)}@staff.tests.example.test`
  const [user] = await db.asAdmin<{ id: string }>(
    `insert into auth."user" (email, "emailVerified") values ($1, true) returning id`,
    [email],
  )
  made.push(user!.id)
  if (role)
    await db.asAdmin(
      "insert into public.role_assignments (user_id, role, granted_by) values ($1, $2, 'tests')",
      [user!.id, role],
    )
  return { userId: user!.id, email }
}

/**
 * A staff account of the test's own: a fresh verified account with `role` (none for a stranger), its own factor and a
 * stepped-up session. Concurrent runs never share one. `removeStaffAccounts` deletes the file's accounts, and with them
 * their roles, factors, sessions and step-ups (every key to an account cascades); call it in afterAll.
 */
export async function staffAccount(
  db: Db,
  prefix: string,
  role: "editor" | "admin" | null = "editor",
  options: Parameters<typeof staffSession>[3] = {},
) {
  const { userId, email } = await staffUser(db, prefix, role)
  const session = await staffSession(db, prefix, userId, options)
  return { ...session, email }
}
