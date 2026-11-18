import type { Page } from "@playwright/test"

import { expect } from "./fixtures"

// Sign-in in e2e (tickets 07 and 83): the real form, the real mail in Mailpit, the real confirm button. Each caller is
// its own client (x-forwarded-for, as an appending proxy leaves it: whatever the client wrote, then the address the
// proxy saw, which the limits key on; ticket 64 F2), so tests never share the per-IP limit.
const INBOX = process.env.LOCAL_INBOX_URL!

export const ownClientIp = (page: Page) =>
  page.setExtraHTTPHeaders({
    "x-forwarded-for": `10.0.0.1, 198.51.100.${Math.floor(Math.random() * 250) + 1}`,
  })

type InboxMessage = { ID: string; Subject: string; To: { Address: string }[] }

/** The text of the latest mail to `to` (with this subject, if given), waiting for Mailpit to receive it. */
export async function mailedText(to: string, subject?: string) {
  let id: string | undefined
  await expect(async () => {
    const search = await fetch(
      new URL(`/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`, INBOX),
    )
    const { messages } = (await search.json()) as { messages: InboxMessage[] }
    id = messages.find(
      (m) => m.To.some((t) => t.Address === to) && (subject === undefined || m.Subject === subject),
    )?.ID
    expect(id).toBeDefined()
  }).toPass()
  const { Text } = (await (await fetch(new URL(`/api/v1/message/${id}`, INBOX))).json()) as {
    Text: string
  }
  return Text
}

/** The sign-in link mailed to `to`. */
export const mailedLink = async (to: string) =>
  new URL(/http\S+\/auth\/callback\S+/.exec(await mailedText(to))![0])

/** Signs in through /login, the mailed link and the confirm button. */
export async function signInByMail(page: Page, email: string) {
  await ownClientIp(page)
  await page.goto("/login")
  await page.getByLabel("Work email").fill(email)
  await page.getByRole("button", { name: "Email me a sign-in link" }).click()
  await expect(page.getByRole("status").getByRole("heading", { level: 1 })).toHaveText(
    "Check your inbox.",
  )
  const link = await mailedLink(email)
  await page.goto(`${link.pathname}${link.search}`)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You're signed in.")
}
