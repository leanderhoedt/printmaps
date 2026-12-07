import { readFileSync } from "node:fs"

import type { Page } from "@playwright/test"
import pg from "pg"

import { expect, guardContext, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"
import { mailedLink, mailedText, ownClientIp } from "./mail"

// Ticket 33 (FR-025, FR-014, FR-031; COPY §8; TEST-SEAMS S3; scenario 6 part): from an unclaimed profile, an owner
// starts a claim, signs in by the mailed link, comes back to the evidence step, and files the claim; it stays pending
// and the profile is unchanged. A competing request shows the notice, never who. Claims are private and change
// nothing public, so these run with the other tests; each makes its own accounts and deletes them.
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
const D10 = "d0000000-0000-4000-8000-000000000010"
const stamp = Date.now()
const emails: string[] = []
test.afterAll(async () => {
  await admin.query('delete from auth."user" where email = any($1)', [emails]) // their claims go with them
  await admin.end()
})
test.use({ contextOptions: { reducedMotion: "reduce" } })

/** Signs in through /login with `next`, the mailed link and the confirm button; lands on `next`. */
async function signInTo(page: Page, email: string) {
  emails.push(email)
  await ownClientIp(page)
  await page.getByLabel("Work email").fill(email)
  await page.getByRole("button", { name: "Email me a sign-in link" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 1 })).toHaveText(
    "Check your inbox.",
  )
  const link = await mailedLink(email)
  await page.goto(`${link.pathname}${link.search}`)
  await page.getByRole("button", { name: "Sign in" }).click()
}

test("an owner claims an unclaimed profile: entry, sign-in, evidence, received; nothing public changes", async ({
  page,
  request,
}, info) => {
  once(info)
  test.setTimeout(90_000)
  // The profile's text once it has stopped changing, to compare after the claim. Its map adds to the text: a status
  // when it is ready, and its place names a little later. (Share… used to be the sign that the page runs, but only a
  // browser with a share sheet shows it, which Chrome on Linux has not.)
  const profileText = async () => {
    await page.goto("/shops/demo-quick-print-10")
    await expect(page.getByRole("status").filter({ hasText: /^Map ready\./ })).toBeAttached()
    let text = ""
    await expect
      .poll(
        async () => {
          const next = await page.getByRole("main").innerText()
          const same = next === text
          text = next
          return same
        },
        { intervals: [300] },
      )
      .toBe(true)
    return text
  }
  const before = await profileText()
  await expect(page.getByRole("heading", { name: "Not claimed yet" })).toBeVisible()
  await page.getByRole("link", { name: "Own this shop? Claim it." }).click()

  // Entry: what claiming is and is not, and the neutrality line (BRAND-VALIDATION §6, FR-031).
  await expect(page).toHaveURL(/\/shops\/demo-quick-print-10\/claim$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Claim Demo Quick Print 10.")
  await expect(
    page.getByText("Free. You never need PREPTA to claim, edit or be listed."),
  ).toBeVisible()
  await expect(page.getByRole("heading", { name: "What claiming is not" })).toBeVisible()
  await page.getByRole("link", { name: "Start claim" }).click()

  // Signed out: step 1 is the sign-in, beside the listing, and the mailed link comes back to the evidence step.
  await expect(page).toHaveURL(/\/shops\/demo-quick-print-10\/claim\/sign-in$/)
  await expect(page.getByText("Step 1 of 3 · Sign in", { exact: true })).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Enter your work email.")
  await expect(page.getByLabel("Work email")).toHaveAccessibleDescription(
    "An address at your shop’s own website domain helps the review, but it’s only one signal.",
  )
  const email = `owner-${stamp}@demo-quick-print-10.example` // at the shop's website host
  await signInTo(page, email)
  await expect(page).toHaveURL(/\/shops\/demo-quick-print-10\/claim\/evidence$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Show us you represent Demo Quick Print 10.",
  )
  const domain = page.getByRole("checkbox", { name: /Email at the shop’s website domain/ })
  await expect(domain).toBeEnabled() // the address is at demo-quick-print-10.example
  await expect(page.getByRole("checkbox", { name: /callback/ })).toBeDisabled() // no public number on record
  // No news consent: no news mailing exists (PR-9, approved by the owner 2026-11-13).
  await expect(page.getByText("Occasional news")).toHaveCount(0)
  await page.getByLabel("Your role").selectOption("owner")
  await domain.click()
  await page.getByLabel("Notes for the editor (optional)").fill("I run the shop with my partner.")
  await page.getByRole("checkbox", { name: "Email me about this claim" }).click()
  await page.getByRole("button", { name: "Submit claim" }).click()

  // Received: pending, the stepper, and the mail with the claim's page.
  await expect(page).toHaveURL(/\/dashboard\/claims\/[0-9a-f-]{36}$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Claim received.")
  await expect(page.getByRole("list", { name: "Claim progress" })).toContainText("Editor review")
  const claimPage = new URL(page.url()).pathname
  expect(await mailedText(email, "We received your claim for Demo Quick Print 10")).toContain(
    claimPage,
  )
  // Scenario 6 (part): nothing public changes.
  expect(await profileText()).toBe(before)
  await page.goto(claimPage)

  // Ticket 53: a private document, added on the claim's page, listed by name; the editors' route answers 404 to the
  // claimant and to anyone signed out, whatever link they hold.
  // An image (the flow that never needs the malware scanner, ticket 98): made anew without metadata.
  await page.getByLabel("Document", { exact: true }).setInputFiles({
    name: "register-extract.jpg",
    mimeType: "image/jpeg",
    buffer: readFileSync("tests/fixtures/media/M-OK.jpg"),
  })
  await page.getByRole("button", { name: "Add the document" }).click()
  await expect(page.getByRole("status")).toHaveText("Added. Only editors can open it.")
  await expect(page.getByRole("list", { name: "Documents you added" })).toHaveText(
    "register-extract.jpg",
  )
  const {
    rows: [doc],
  } = await admin.query<{ id: string }>(
    "select id from public.claim_documents where claim_id = $1",
    [claimPage.split("/").at(-1)],
  )
  const fileUrl = `/admin/claims/${claimPage.split("/").at(-1)}/documents/${doc!.id}?expires=9999999999&signature=x`
  expect((await page.request.get(fileUrl)).status()).toBe(404) // the claimant
  expect((await request.get(fileUrl)).status()).toBe(404) // signed out (no session cookie)
  await page.goto(claimPage)

  // A competing request (another account's, filed as the database would): the notice, never who.
  const rival = `rival-${stamp}@claims-e2e.example.test`
  emails.push(rival)
  await admin.query(
    `with u as (insert into auth."user" (email, "emailVerified") values ($1, true) returning id)
     insert into public.claims (shop_id, user_id, role) select $2, id, 'manager' from u`,
    [rival, D10],
  )
  await page.reload()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your claim is in review.")
  await expect(page.getByRole("status")).toContainText(
    "Another request for this business is under review.",
  )
  await expect(page.getByRole("main")).not.toContainText(rival)
  await expectAccessible(page)
})

test("the claim steps are accessible, fit at every width in light and dark, and work by keyboard", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(240_000) // about 70 axe scans
  const sweep = async (heading: string) => {
    for (const colorScheme of ["light", "dark"] as const)
      for (const width of [360, 390, 768, 1280, 1440]) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading)
        await expectNoOverflow(page)
        await expectAccessible(page)
      }
    await page.setViewportSize({ width: 1440, height: 900 })
  }
  // D14: the journey above claims D10, so this sweep never meets its competing notice.
  const shop = "/shops/demo-home-studio-14"
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(shop)
  const claimLink = page.getByRole("link", { name: "Own this shop? Claim it." })
  expect((await claimLink.boundingBox())!.height).toBeGreaterThanOrEqual(44) // a phone's touch target
  await page.goto(`${shop}/claim`)
  await sweep("Claim Demo Home Studio 14.")
  await page.goto(`${shop}/claim/sign-in`)
  await sweep("Enter your work email.")
  await signInTo(page, `widths-${stamp}@claims-e2e.example.test`)
  await expect(page).toHaveURL(/\/claim\/evidence$/)
  // The error state the server answers when the browser's own checks are bypassed.
  await page.goto(`${shop}/claim/evidence?error=updates`)
  await expect(page.getByRole("main").getByRole("alert")).toContainText("There’s 1 problem")
  await expect(
    page.getByRole("checkbox", { name: "Email me about this claim" }),
  ).toHaveAccessibleDescription(/Tick “Email me about this claim”/)
  await sweep("Show us you represent Demo Home Studio 14.")
  await page.setViewportSize({ width: 390, height: 844 })
  const consentRow = page.locator("label", {
    has: page.getByRole("checkbox", { name: "Email me about this claim" }),
  })
  expect((await consentRow.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.setViewportSize({ width: 1440, height: 900 })
  // The keyboard path: the role, then Tab to the required consent, Space, Tab to Submit, Enter.
  await page.getByLabel("Your role").selectOption("manager")
  await page.getByLabel("Your role").focus()
  const consent = page.getByRole("checkbox", { name: "Email me about this claim" })
  for (let i = 0; i < 12 && !(await consent.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press("Tab")
  await expect(consent).toBeFocused()
  await page.keyboard.press("Space")
  await expect(consent).toBeChecked()
  const submit = page.getByRole("button", { name: "Submit claim" })
  for (let i = 0; i < 4 && !(await submit.evaluate((el) => el === document.activeElement)); i++)
    await page.keyboard.press("Tab")
  await expect(submit).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/\/dashboard\/claims\/[0-9a-f-]{36}$/)
  await sweep("Claim received.")
  // Ticket 39: the claimant's page once an editor rejects it, with the reason (set as the database would).
  const claimId = new URL(page.url()).pathname.split("/").at(-1)
  await admin.query(
    `update public.claims set status = 'rejected', decided_at = now(),
       decided_by = 'c0000000-0000-4000-8000-000000000002',
       decision_reason = 'The document didn’t show a link between your name and the shop.' where id = $1`,
    [claimId],
  )
  await page.reload()
  await expect(page.getByRole("main")).toContainText("Reason from the editor")
  await sweep("Claim not approved.")
  // Approved, then ended by a later override (set as the database would).
  await admin.query(
    `update public.claims set status = 'approved', decision_reason = 'Checked', ended_at = now() where id = $1`,
    [claimId],
  )
  await page.reload()
  await sweep("You no longer manage Demo Home Studio 14.")
})

test("a claim page of a claimed or unpublished listing, and an unknown claim, are the 404", async ({
  page,
  request,
}, info) => {
  once(info)
  for (const path of [
    "/shops/demo-print-house-01/claim",
    "/shops/demo-print-house-01/claim/sign-in",
    "/shops/demo-draft-17/claim",
  ])
    expect((await request.get(path)).status(), path).toBe(404)
  await page.goto("/login?next=/dashboard/claims/0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f")
  await signInTo(page, `stranger-${stamp}@claims-e2e.example.test`)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page isn’t available.")
})

// Found by the audit (2026-11-19): signed out, the evidence step answered 200 with its redirect inside the stream, so a
// browser without JavaScript stayed on an empty page. Proxy now sends a signed-out visitor to the sign-in step first.
test("signed out, the evidence step redirects to its sign-in step, with or without JavaScript", async ({
  request,
  browser,
}, info) => {
  once(info)
  const evidence = "/shops/demo-copy-shop-07/claim/evidence"
  const answer = await request.get(evidence, { maxRedirects: 0 })
  expect(answer.status()).toBe(307)
  expect(new URL(answer.headers()["location"]!, "http://localhost").pathname).toBe(
    "/shops/demo-copy-shop-07/claim/sign-in",
  )
  const context = await browser.newContext({ javaScriptEnabled: false })
  const check = await guardContext(context)
  const page = await context.newPage()
  await page.goto(evidence)
  await expect(page).toHaveURL(/\/claim\/sign-in$/)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Enter your work email.")
  await context.close()
  check()
})
