import { createHmac } from "node:crypto"
import pg from "pg"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY } from "./helpers"
import { mailedLink, ownClientIp } from "./mail"

// Tickets 07 and 83 (FR-024, COPY §8, TEST-SEAMS S7/S11, D-037): an owner signs in with a link from the local inbox
// (Mailpit), sees the signed-in state and signs out; a bad link says so; visitors never get a session; no Better Auth
// or database endpoint is served. The test runner checks and cleans up as the migration owner, and each test deletes
// its own user (projects run in parallel).
const DOMAIN = "sign-in-e2e.example.test"
const admin = new pg.Pool({ connectionString: process.env.DATABASE_URL_ADMIN, max: 2 })
test.afterAll(() => admin.end())
const isSession = (name: string) => name.startsWith("atlas.") || name.startsWith("__Secure-atlas.")

test("/login: heading, form and the owner entry in the header, accessible", async ({
  page,
}, info) => {
  await page.goto("/")
  if (!isPhone(info))
    await expect(
      page.getByRole("banner").getByRole("link", { name: "For shop owners" }),
    ).toHaveAttribute("href", "/login")
  await page.goto("/login")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
  await expect(page.getByLabel("Work email")).toBeVisible()
  const submit = page.getByRole("button", { name: "Email me a sign-in link" })
  expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test(
  "an owner signs in with the link from the inbox, sees the signed-in state and signs out",
  JOURNEY,
  async ({ page }, info) => {
    await ownClientIp(page)
    const email = `owner-${info.project.name.replace(/\W/g, "-")}-${Date.now()}@${DOMAIN}`
    await page.goto("/login")
    // One submit: before hydration the form still posts (progressive enhancement), and a second link would replace the
    // first.
    await page.getByLabel("Work email").fill(email)
    await page.getByRole("button", { name: "Email me a sign-in link" }).click()
    const sent = page.getByRole("status")
    await expect(sent.getByRole("heading", { level: 1 })).toHaveText("Check your inbox.")
    await expect(sent).toContainText(
      `We sent a sign-in link to ${email}. It expires in 60 minutes.`,
    )
    // "Send again" waits 60 seconds, and says why (approved claim.html "sent" step).
    await expect(sent.getByRole("button", { name: "Send again" })).toBeDisabled()
    await expect(sent).toContainText(/Available again in 0:[0-5]\d/)
    await expectAccessible(page)

    // Opening the link changes nothing (a mail scanner may open it); the button signs in.
    const link = await mailedLink(email)
    await page.goto(`${link.pathname}${link.search}`)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Finish signing in")
    await expect(page.getByRole("main")).toContainText(`Sign in to Print Shop Atlas as ${email}.`)
    await expectAccessible(page)
    expect((await page.context().cookies()).filter((c) => isSession(c.name))).toEqual([])
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")
    await expect(page.getByRole("main")).toContainText(`Signed in as ${email}.`)
    const session = (await page.context().cookies()).filter((c) => isSession(c.name))
    expect(session.length).toBeGreaterThan(0)
    for (const cookie of session) expect([cookie.httpOnly, cookie.sameSite]).toEqual([true, "Lax"])

    // The link works once: a second use says so, and the session stays.
    await page.goto(`${link.pathname}${link.search}`)
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/login\?link=invalid$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")

    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
    expect((await page.context().cookies()).filter((c) => isSession(c.name) && c.value)).toEqual([])
    await admin.query('delete from auth."user" where email = $1', [email])
  },
)

test("a bad or used link returns to /login with a message", async ({ page }) => {
  const message = "This sign-in link has expired or was already used. Ask for a new one below."
  // A well-formed link with a token that does not exist: the confirm button reports it.
  await page.goto(`/auth/callback?token=notatokennotatokennotatoken&email=a%40${DOMAIN}`)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/login\?link=invalid$/)
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(message)
  // Malformed links go straight back.
  for (const query of ["?email=a%40b.be", "?token=x", ""]) {
    await page.goto(`/auth/callback${query}`)
    await expect(page).toHaveURL(/\/login\?link=invalid$/)
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(message)
  }
})

test("a forged session cookie signs nobody in", async ({ page, context }) => {
  await context.addCookies([
    { name: "atlas.session_token", value: "forged.signature", url: "http://localhost:3100" },
  ])
  await page.goto("/login")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
})

test("no Better Auth or database endpoint is served (D-037, ADR-0008)", async ({
  request,
}, info) => {
  test.skip(info.project.name !== "1440x900-light", "server checks run once")
  for (const [method, path] of [
    ["POST", "/api/auth/sign-in/magic-link"],
    ["GET", "/api/auth/magic-link/verify?token=x"],
    ["GET", "/api/auth/get-session"],
    ["POST", "/api/auth/sign-up/email"],
    ["GET", "/rest/v1/shops"],
    ["POST", "/auth/v1/otp"],
  ] as const) {
    const res = await request.fetch(path, {
      method,
      data: method === "POST" ? { email: `probe@${DOMAIN}` } : undefined,
    })
    expect(res.status(), `${method} ${path}`).toBe(404)
  }
  const { rows } = await admin.query('select 1 from auth."user" where email = $1', [
    `probe@${DOMAIN}`,
  ])
  expect(rows).toEqual([])
})

test("over the limit, the form says when to try again, and nothing is sent", async ({
  page,
}, info) => {
  const email = `limited-${info.project.name.replace(/\W/g, "-")}-${Date.now()}@${DOMAIN}`
  const key = createHmac("sha256", process.env.ABUSE_HMAC_SECRET!)
    .update(`email:${email}`)
    .digest("hex")
  await admin.query(
    "insert into public.sign_in_requests (key_hash) select $1 from generate_series(1, 5)",
    [key],
  )
  await ownClientIp(page)
  await page.goto("/login")
  await page.getByLabel("Work email").fill(email)
  await page.getByRole("button", { name: "Email me a sign-in link" }).click()
  const alert = page.getByRole("main").getByRole("alert")
  await expect(alert).toContainText("Too many sign-in requests.")
  await expect(alert).toContainText(/Nothing was sent\. Try again in (60|59) minutes\./)
  await expect(page.getByLabel("Work email")).toHaveValue(email)
  await expectAccessible(page)
  await expectNoOverflow(page)
})

test("Use a different email starts again with an empty form", async ({ page }, info) => {
  await ownClientIp(page)
  const email = `different-${info.project.name.replace(/\W/g, "-")}-${Date.now()}@${DOMAIN}`
  await page.goto("/login")
  await page.getByLabel("Work email").fill(email)
  await page.getByRole("button", { name: "Email me a sign-in link" }).click()
  await expect(page.getByRole("status")).toContainText("Check your inbox.")
  await page.getByRole("button", { name: "Use a different email" }).click()
  await expect(page.getByLabel("Work email")).toHaveValue("")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
  // A request makes no account (only a confirmed link does), so there is nothing to delete.
  const { rows } = await admin.query('select 1 from auth."user" where email = $1', [email])
  expect(rows).toEqual([])
})

test("visitors browse without a session: no cookie on the home page, a profile, /about or /explore", async ({
  page,
}) => {
  for (const path of ["/", "/shops/demo-print-house-01", "/about", "/explore?place=ghent"]) {
    await page.goto(path)
    await expect(page.getByRole("main")).toBeVisible()
  }
  expect(await page.context().cookies()).toEqual([])
})
