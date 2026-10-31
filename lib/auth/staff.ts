import "server-only"

import type { AMREntry, Factor, SupabaseClient, User } from "@supabase/supabase-js"
import { connection } from "next/server"

import type { Database } from "@/lib/db/supabase-types"

import { authClient } from "./server"
import { staffAccess, type StaffAccess } from "./staff-access"

// The server's staff check (ticket 16, FR-053.2–5, D-043; ticket 10 hand-off). Every /admin page, Server Action and
// Proxy decision reads it. Roles and factor registrations come from role_assignments and staff_factors through the
// user's own verified session (metadata never counts); the assurance level and methods come from the access token after
// its signature is checked.

export type StaffSession = {
  access: StaffAccess
  user: User | null
  /** The verified TOTP factor registered with a set-up code: the one the sign-in challenge uses. */
  factor: Factor | null
  /** A verified TOTP factor that no set-up code registered yet (added straight through Supabase Auth). */
  pendingFactor: Factor | null
}

const SIGNED_OUT: StaffSession = {
  access: { status: "signed_out" },
  user: null,
  factor: null,
  pendingFactor: null,
}

/** The staff decision for the session this client carries. `now` is in seconds. */
export async function readStaffSession(
  client: SupabaseClient<Database>,
  now = Date.now() / 1000,
): Promise<StaffSession> {
  // Verified by the Auth server, so a revoked or signed-out session fails here.
  const { data: userData } = await client.auth.getUser()
  const user = userData.user
  if (!user) return SIGNED_OUT
  const { data } = await client.auth.getClaims()
  const claims = data?.claims
  if (!claims || claims.sub !== user.id) return SIGNED_OUT
  const [roles, registrations] = await Promise.all([
    client.from("role_assignments").select("role").eq("user_id", user.id),
    client.from("staff_factors").select("factor_id").eq("user_id", user.id),
  ])
  // Fails closed: without the rows, nobody is staff and no factor is registered.
  for (const { error } of [roles, registrations])
    if (error) console.error("Staff check failed:", error.message)
  const registered = new Set(registrations.data?.map((r) => r.factor_id))
  const verified = (user.factors ?? []).filter(
    (f) => f.factor_type === "totp" && f.status === "verified",
  )
  const factor = verified.find((f) => registered.has(f.id)) ?? null
  const pendingFactor = verified.find((f) => !registered.has(f.id)) ?? null
  return {
    user,
    factor,
    pendingFactor,
    access: staffAccess(
      {
        userId: user.id,
        roles: roles.data?.map((r) => r.role) ?? [],
        hasRegisteredFactor: factor !== null,
        hasPendingFactor: pendingFactor !== null,
        aal: claims.aal,
        amr: (claims.amr ?? []).filter((m): m is AMREntry => typeof m === "object"),
      },
      now,
    ),
  }
}

/** The staff decision for this request's session (Server Components and Server Actions). */
export async function staffSession() {
  await connection() // the decision reads the clock: request time, never prerendered
  return readStaffSession(await authClient())
}
