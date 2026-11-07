import { totp } from "../support/totp"
import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, JOURNEY, once, oncePerEngine } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, SETUP_CODE, staffAccounts } from "./staff"

// Tickets 16 and 84 (FR-053.3–6, TEST-SEAMS S4, scenario 16): /admin answers 403 until an editor has a registered second
// factor entered in this session; enrolment with a set-up code, the challenge at each sign-in, and the audit trail. Each
// test makes its own account and role (projects run in parallel) and deletes it; sign-ins go through /login and the
// mailed link. The flows run once per engine and the width sweep once, to keep the run short.
const DOMAIN = "admin-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
test.afterAll(end)

const signIn = signInByMail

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
      // The enrolment code's step cannot be used again (no replay), so the next step's code, which the window accepts.
      await page.getByLabel("6-digit code").fill(totp(key, Date.now() + 30_000))
      await page.getByRole("button", { name: "Verify" }).click()
      await expect(page).toHaveURL(/\/admin$/)

      // FR-053.6: sign-ins, factor changes and the role change are in the audit trail.
      const { rows: events } = await admin.query<{ action: string }>(
        "select action from public.audit_events where subject_user = $1 order by id",
        [editor.id],
      )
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
  // 100 axe scans in one browser: about 30 seconds on an idle machine, past the 30-second default under load.
  test.slow()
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
    // Ticket 25: the listings queue, and a listing's page with its done and error states (read only: nothing changes).
    await page.goto("/admin/listings")
    await sweep("Listings")
    await page.goto("/admin/listings/d0000000-0000-4000-8000-000000000017?done=publish")
    await sweep("Demo Draft 17")
    await page.goto("/admin/listings/d0000000-0000-4000-8000-000000000017?error=conflict")
    await sweep("Demo Draft 17")
    // The confirmation before a suppression (opened, then dismissed with Esc: nothing changes).
    await page.goto("/admin/listings/d0000000-0000-4000-8000-000000000001")
    await page.getByRole("region", { name: "Status" }).getByLabel("Reason").fill("Width check only")
    await page.getByRole("button", { name: "Suppress", exact: true }).click()
    const confirm = page.getByRole("alertdialog")
    for (const colorScheme of ["light", "dark"] as const)
      for (const width of widths) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await expect(confirm).toBeVisible()
        await expectNoOverflow(page)
        await expectAccessible(page)
      }
    await page.keyboard.press("Escape")
    await expect(confirm).toHaveCount(0)
    await expect(page.getByRole("button", { name: "Suppress", exact: true })).toBeFocused()
  } finally {
    await editor.remove()
  }
})
