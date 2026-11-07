import type { Actor } from "../../lib/listings"
import type { testDb } from "./db"

/**
 * A Better Auth session for the account, as the migration owner makes it, stepped up with a registered factor unless
 * told otherwise (tickets 25 and 32). Its token starts with `prefix`, so a test file can delete its own sessions.
 */
export async function staffSession(
  db: ReturnType<typeof testDb>,
  prefix: string,
  userId: string,
  { stepUp = true, registered = true, createdAgo = "1 minute", expiresIn = "1 day" } = {},
): Promise<Actor & { sessionId: string }> {
  const token = `${prefix}-${userId}-${Math.random()}`
  const [s] = await db.asAdmin<{ id: string }>(
    `insert into auth.session ("expiresAt", "createdAt", token, "userId")
     values (now() + $1::interval, now() - $2::interval, $3, $4) returning id`,
    [expiresIn, createdAgo, token, userId],
  )
  if (stepUp) {
    const [f] = await db.asAdmin<{ id: string }>(
      `insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
       values ($1, 'sealed', case when $2 then now() end)
       on conflict (user_id) do update set registered_at = excluded.registered_at returning id`, // one per account
      [userId, registered],
    )
    await db.asAdmin(
      "insert into public.staff_step_ups (session_id, user_id, factor_id) values ($1, $2, $3)",
      [s!.id, userId, f!.id],
    )
  }
  return { userId, sessionToken: token, sessionId: s!.id }
}

/** A verified account, as Better Auth makes one after a confirmed link, with a live session (no step-up). */
export async function verifiedAccount(
  db: ReturnType<typeof testDb>,
  prefix: string,
  email: string,
): Promise<Actor & { sessionId: string }> {
  const [user] = await db.asAdmin<{ id: string }>(
    `insert into auth."user" (email, "emailVerified") values ($1, true) returning id`,
    [email],
  )
  return staffSession(db, prefix, user!.id, { stepUp: false })
}
