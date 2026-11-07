import type { Page } from "@playwright/test"
import pg from "pg"

import { totp } from "../support/totp"
import { expect } from "./fixtures"

// Staff accounts for e2e (tickets 16, 84 and 25): each test makes its own account and role (projects run in parallel)
// and deletes it. The test runner sets up and cleans up as the migration owner, never through the app; call `end()`
// in afterAll.
export function staffAccounts(domain: string) {
  // The test runner sets up and cleans up as the migration owner, never through the app.
  const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })

  /** Grants or revokes the editor role as `pnpm roles` does (with its audit event). */
  async function setRole(userId: string, grant: boolean) {
    const client = await admin.connect()
    try {
      await client.query("begin")
      await client.query("select set_config('app.actor', 'e2e', true)")
      await client.query(
        grant
          ? "insert into public.role_assignments (user_id, role, granted_by) values ($1, 'editor', 'e2e')"
          : "delete from public.role_assignments where user_id = $1",
        [userId],
      )
      await client.query("commit")
    } finally {
      client.release()
    }
  }

  /** A fresh account, with the editor role and a set-up code unless `editor` is false. Returns its email, id and a cleanup. */
  async function account(name: string, editor = true) {
    const email = `${name.replace(/\W/g, "-")}-${Date.now()}@${domain}`
    const { rows } = await admin.query<{ id: string }>(
      `insert into auth."user" (email, "emailVerified") values ($1, true) returning id`,
      [email],
    )
    const id = rows[0]!.id
    if (editor) {
      await setRole(id, true)
      await admin.query(
        `insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
         values ($1, public.setup_code_hash($2), now() + interval '1 hour', 'e2e')`,
        [id, SETUP_CODE],
      )
    }
    return {
      email,
      id,
      remove: async () => {
        if (editor) await setRole(id, false)
        await admin.query('delete from auth."user" where id = $1', [id])
      },
    }
  }

  return { admin, account, setRole, end: () => admin.end() }
}

/** The set-up code each test editor gets, as `pnpm roles grant` would issue one (D-043). */
export const SETUP_CODE = "E2E0-TEST-CODE"

/** Sets up TOTP at /admin/mfa through the page, with the set-up code, and returns the key it showed. */
export async function enrol(page: Page) {
  // Keyboard only: type the code and press Enter.
  await page.getByLabel("Set-up code from your admin").fill(SETUP_CODE.toLowerCase())
  await page.getByLabel("Set-up code from your admin").press("Enter")
  await expect(
    page.getByRole("img", { name: "QR code that adds Print Shop Atlas to an authenticator app" }),
  ).toBeVisible()
  const key = (await page.locator("main code").textContent())!.trim()
  await page.getByLabel("6-digit code").fill(totp(key))
  await page.getByRole("button", { name: "Turn on two-step verification" }).click()
  await expect(page).toHaveURL(/\/admin$/)
  return key
}
