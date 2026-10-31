import { createHmac } from "node:crypto"
import type { Page } from "@playwright/test"
import { createClient } from "@supabase/supabase-js"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, isPhone, JOURNEY } from "./helpers"

// Ticket 07 (FR-024, COPY §8, TEST-SEAMS S7/S11): an owner signs in with a link from the local inbox (Mailpit), sees
// the signed-in state and signs out; a bad link says so; visitors never get a session. The service-role client (test
// runner only) fills the rate limit for one test, and each test deletes its own user (projects run in parallel).
const INBOX = process.env.LOCAL_INBOX_URL!
const DOMAIN = "sign-in-e2e.example.test"
const service = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
)

/** Each test is its own client (as the platform's x-forwarded-for shows it), so tests never share an IP limit. */
const ownClientIp = (page: Page) =>
  page.setExtraHTTPHeaders({
    "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 250) + 1}, 10.0.0.1`,
  })

type InboxMessage = { ID: string; To: { Address: string }[] }
/** The sign-in link mailed to `to`, waiting for Mailpit to receive it. */
async function mailedLink(to: string) {
  let id: string | undefined
  await expect(async () => {
    const search = await fetch(
      new URL(`/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`, INBOX),
    )
    const { messages } = (await search.json()) as { messages: InboxMessage[] }
    id = messages.find((m) => m.To.some((t) => t.Address === to))?.ID
    expect(id).toBeDefined()
  }).toPass()
  const { Text } = (await (await fetch(new URL(`/api/v1/message/${id}`, INBOX))).json()) as {
    Text: string
  }
  return new URL(/http\S+\/auth\/callback\S+/.exec(Text)![0])
}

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
    expect((await page.context().cookies()).filter((c) => c.name.startsWith("sb-"))).toEqual([])
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")
    await expect(page.getByRole("main")).toContainText(`Signed in as ${email}.`)
    const session = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"))
    expect(session.length).toBeGreaterThan(0)
    for (const cookie of session) expect([cookie.httpOnly, cookie.sameSite]).toEqual([true, "Lax"])

    // The link works once: a second use says so, and the session stays.
    await page.goto(`${link.pathname}${link.search}`)
    await page.getByRole("button", { name: "Sign in" }).click()
    await expect(page).toHaveURL(/\/login\?link=invalid$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")

    await page.getByRole("button", { name: "Sign out" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
    expect(
      (await page.context().cookies()).filter((c) => c.name.startsWith("sb-") && c.value),
    ).toEqual([])
    const { data } = await service.auth.admin.listUsers({ perPage: 1000 })
    for (const user of data.users.filter((u) => u.email === email))
      await service.auth.admin.deleteUser(user.id)
  },
)

test("a bad or used link returns to /login with a message", async ({ page }) => {
  const message = "This sign-in link has expired or was already used. Ask for a new one below."
  // A well-formed link with a token that does not exist: the confirm button reports it.
  await page.goto(`/auth/callback?token_hash=not-a-token&type=magiclink&email=a%40${DOMAIN}`)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page).toHaveURL(/\/login\?link=invalid$/)
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(message)
  // Malformed links go straight back.
  for (const query of [
    "?type=recovery&token_hash=x&email=a%40b.be",
    "?token_hash=x&type=magiclink",
    "",
  ]) {
    await page.goto(`/auth/callback${query}`)
    await expect(page).toHaveURL(/\/login\?link=invalid$/)
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(message)
  }
})

test("a forged session cookie signs nobody in", async ({ page, context }) => {
  const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname.split(".")[0]
  const forged = {
    access_token: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.forged", // gitleaks:allow (test fixture, not a secret)
    refresh_token: "x",
    expires_at: 4102444800,
    token_type: "bearer",
    user: { id: "x", email: "admin@example.test" },
  }
  await context.addCookies([
    {
      name: `sb-${ref}-auth-token`,
      value: `base64-${Buffer.from(JSON.stringify(forged)).toString("base64url")}`,
      url: "http://localhost:3100",
    },
  ])
  await page.goto("/login")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in")
  await expect(page.getByRole("main")).not.toContainText("admin@example.test")
})

test("over the limit, the form says when to try again, and nothing is sent", async ({
  page,
}, info) => {
  const email = `limited-${info.project.name.replace(/\W/g, "-")}-${Date.now()}@${DOMAIN}`
  const key = createHmac("sha256", process.env.ABUSE_HMAC_SECRET!)
    .update(`email:${email}`)
    .digest("hex")
  await service
    .from("sign_in_requests")
    .insert(Array.from({ length: 5 }, () => ({ key_hash: key })))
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
  const { data } = await service.auth.admin.listUsers({ perPage: 1000 })
  for (const user of data.users.filter((u) => u.email === email))
    await service.auth.admin.deleteUser(user.id)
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
