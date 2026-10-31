import type { Page } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"
import postgres from "postgres"

import { totp } from "../support/totp"
import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, once, oncePerEngine } from "./helpers"

// Ticket 16 (FR-053.3–6, TEST-SEAMS S4, scenario 16): /admin answers 403 until an editor has a verified second factor;
// enrolment, the challenge at each sign-in, removal, and the audit trail. Each test makes its own account and role
// (projects run in parallel) and deletes it. Sign-ins and codes count against Supabase Auth's per-IP limits, which all
// tests share, so the flows run once per engine and the width sweep runs once.
const DOMAIN = "admin-e2e.example.test"
const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
)
const sql = postgres(process.env.ROLES_DATABASE_URL!, { max: 1, onnotice: () => {} })
test.afterAll(() => sql.end())

/** Grants or revokes a role over the privileged connection, as `pnpm roles` does (with its audit event). */
const setRole = (userId: string, grant: boolean) =>
  sql.begin(async (tx) => {
    await tx`select set_config('app.actor', 'e2e', true)`
    await (grant
      ? tx`insert into public.role_assignments (user_id, role, granted_by) values (${userId}, 'editor', 'e2e')`
      : tx`delete from public.role_assignments where user_id = ${userId}`)
  })

/** The set-up code each test editor gets, as `pnpm roles grant` would issue one (D-043). */
const SETUP_CODE = "E2E0-TEST-CODE"

/** A fresh account, with the editor role and a set-up code unless `editor` is false. Returns its email, id and a cleanup. */
async function account(name: string, editor = true) {
  const email = `${name.replace(/\W/g, "-")}-${Date.now()}@${DOMAIN}`
  const created = await service.auth.admin.createUser({ email, email_confirm: true })
  if (created.error) throw created.error
  const id = created.data.user.id
  if (editor) {
    await setRole(id, true)
    await sql`insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
              values (${id}, public.setup_code_hash(${SETUP_CODE}), now() + interval '1 hour', 'e2e')`
  }
  return {
    email,
    id,
    remove: async () => {
      if (editor) await setRole(id, false)
      await service.auth.admin.deleteUser(id)
    },
  }
}

/** Signs in through the app's own confirm page, with a link made for the address (as the mail would carry it). */
async function signIn(page: Page, email: string) {
  const link = await service.auth.admin.generateLink({ type: "magiclink", email })
  if (link.error) throw link.error
  const query = new URLSearchParams({
    token_hash: link.data.properties.hashed_token,
    type: "magiclink",
    email,
  })
  await page.goto(`/auth/callback?${query}`)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")
}

/** Sets up TOTP at /admin/mfa through the page, with the set-up code, and returns the key it showed. */
async function enrol(page: Page) {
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

test(
  "scenario 16: an editor without a second factor gets 403, enrols TOTP, and is then let in",
  JOURNEY,
  async ({ page }, info) => {
    oncePerEngine(info)
    const editor = await account(`editor-${info.project.name}`)
    try {
      // Signed out: the ordinary 404, so the admin area is never revealed (docs/03).
      expect((await page.goto("/admin"))?.status()).toBe(404)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page isn’t available.")

      await signIn(page, editor.email)
      const refused = await page.goto("/admin")
      expect(refused?.status()).toBe(403)
      expect(refused?.headers()["x-robots-tag"]).toBe("noindex, nofollow")
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Two-step verification required.",
      )
      await expectAccessible(page)
      await page.getByRole("link", { name: "Continue to two-step verification" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Set up two-step verification",
      )
      // A wrong set-up code changes nothing and says so.
      await page.getByLabel("Set-up code from your admin").fill("WRNG-WRNG-WRNG")
      await page.getByRole("button", { name: "Continue" }).click()
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "That set-up code isn't valid, or it has expired or been used. Ask your admin for a new one.",
      )
      const key = await enrol(page)

      const allowed = await page.goto("/admin")
      expect(allowed?.status()).toBe(200)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Moderation")
      await expect(page.getByRole("main")).toContainText(`Signed in as ${editor.email} · editor.`)
      await expect(page.getByRole("main")).toContainText("No queues yet.")
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "noindex, nofollow",
      )

      // A new sign-in starts at AAL1: the code is asked again, and a wrong one says so.
      await page.context().clearCookies()
      await signIn(page, editor.email)
      expect((await page.goto("/admin"))?.status()).toBe(403)
      await page.goto("/admin/mfa")
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Enter your authenticator code",
      )
      await page.getByLabel("6-digit code").fill("000000")
      await page.getByRole("button", { name: "Verify" }).click()
      await expect(page.getByRole("main").getByRole("alert")).toHaveText(
        "That code didn't work. Codes change every 30 seconds: enter the current one.",
      )
      await page.getByLabel("6-digit code").fill(totp(key))
      await page.getByRole("button", { name: "Verify" }).click()
      await expect(page).toHaveURL(/\/admin$/)

      // FR-053.6: sign-ins, factor changes and the role change are in the audit trail.
      const events = await sql<{ action: string }[]>`
        select action from public.audit_events where subject_user = ${editor.id} order by id`
      expect(events.map((e) => e.action)).toEqual([
        "role.granted",
        "auth.signed_in",
        "mfa.registered",
        "auth.signed_in",
        "mfa.failed",
        "mfa.verified",
      ])
    } finally {
      await editor.remove()
    }
  },
)

test("an account without a role gets the same 404 as a missing page", async ({ page }, info) => {
  once(info)
  const owner = await account("no-role", false)
  try {
    await signIn(page, owner.email)
    // The same headers as any missing page: nothing marks the admin area (docs/03).
    const missing = (await page.goto("/no-such-page"))!.headers()
    const admin = (await page.goto("/admin"))!.headers()
    for (const header of ["cache-control", "x-robots-tag"])
      expect(admin[header], header).toBe(missing[header])
    for (const path of ["/admin", "/admin/mfa", "/admin/forbidden", "/admin/anything"]) {
      const response = await page.goto(path)
      expect(response?.status(), path).toBe(404)
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page isn’t available.")
    }
    await expectAccessible(page)
  } finally {
    await owner.remove()
  }
})

test("the admin pages are accessible and fit at every width, light and dark", async ({
  page,
}, info) => {
  once(info)
  const editor = await account("widths")
  const widths = [360, 390, 768, 1280, 1440]
  const sweep = async (heading: string) => {
    for (const colorScheme of ["light", "dark"] as const)
      for (const width of widths) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
        await expectNoOverflow(page)
        await expectAccessible(page)
      }
    await page.setViewportSize({ width: 1440, height: 900 })
  }
  try {
    await signIn(page, editor.email)
    await page.goto("/admin")
    await sweep("Two-step verification required.")
    await page.goto("/admin/mfa")
    await sweep("Set up two-step verification")
    // The error banner state.
    await page.getByLabel("Set-up code from your admin").fill("WRNG-WRNG-WRNG")
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible()
    await sweep("Set up two-step verification")
    await page.getByLabel("Set-up code from your admin").fill(SETUP_CODE)
    await page.getByRole("button", { name: "Continue" }).click()
    await expect(page.locator("main code")).toBeVisible()
    await sweep("Set up two-step verification")
    const key = (await page.locator("main code").textContent())!.trim()
    await page.getByLabel("6-digit code").fill(totp(key))
    await page.getByRole("button", { name: "Turn on two-step verification" }).click()
    await expect(page).toHaveURL(/\/admin$/)
    await sweep("Moderation")
    await page.goto("/admin/mfa")
    await sweep("Two-step verification")
  } finally {
    await editor.remove()
  }
})
