import type { APIRequestContext, Browser, Page, Route } from "@playwright/test"

import { expect, test } from "./fixtures"
import { ownClientIp, signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 102 (FR-048, the privacy promise; owner 2026-11-19: "Reproduce deterministically"): a change to a listing shows
// on its profile at once, on every server, however a visitor arrives. This project's server (:3101) runs with its wall
// clock 20 s behind its monotonic clock (playwright.config.ts), the condition that made Next.js's "use cache" keep the
// first of two quick changes; :3100 is a second instance of the same build, as a host running several would have. Every
// check compares the profile with what the database committed, never with the success message.
const DOMAIN = "freshness-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const OTHER = "http://localhost:3100"
const stamp = Date.now()
const NAME = `Demo Freshness ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const PROFILE = `/shops/${SLUG}`
type Precision = "exact" | "city" | "hidden"
const LABEL: Record<Precision, string> = {
  exact: "Exact address",
  city: "City level",
  hidden: "Not on the map",
}
const CONFLICT = "Someone changed this listing a moment ago."
let shop = ""
const cleanups: (() => Promise<unknown>)[] = []
test.use({ contextOptions: { reducedMotion: "reduce" } })

test.beforeAll(async () => {
  const { rows } = await admin.query<{ id: string }>(
    `insert into public.shops (slug, name, place_id, postal_code, location, location_precision, listing_status, is_demo)
     select $1, $2, p.id, '9000', extensions.st_point(3.7255, 51.054, 4326)::extensions.geography, 'exact',
            'published', true
     from public.places p where p.slug = 'ghent' returning id`,
    [SLUG, NAME],
  )
  shop = rows[0]!.id
  await admin.query(
    `insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
     values ($1, 'digital', 'in_house', 'owner_declared', '2026-09-01')`,
    [shop],
  )
  cleanups.push(() => admin.query("delete from public.shops where id = $1", [shop]))
})

test.afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup()
  await end()
})

/** What the database committed: the truth every profile is held to. */
const committed = async () =>
  (
    await admin.query<{ precision: Precision; status: string; checked: boolean }>(
      `select s.location_precision as precision, s.listing_status as status,
              exists (select from public.shop_capabilities c
                      where c.shop_id = s.id and c.evidence_level = 'editor_verified') as checked
       from public.shops s where s.id = $1`,
      [shop],
    )
  ).rows[0]!

/** The precision a profile's text shows. */
const shown = (text: string): Precision =>
  text.includes("Shown at city level")
    ? "city"
    : text.includes("The exact address isn't public.")
      ? "hidden"
      : "exact"

/** The profile as each server answers it now: this project's (:3101) and the other instance (:3100). */
async function served(request: APIRequestContext) {
  const out: (Precision | number)[] = []
  for (const origin of ["", OTHER]) {
    const response = await request.get(origin + PROFILE)
    out.push(response.status() === 200 ? shown(await response.text()) : response.status())
  }
  return out
}

/** Both servers serve exactly what the database committed. */
async function bothServeCommitted(request: APIRequestContext) {
  const now = await committed()
  expect(await served(request)).toEqual(
    now.status === "published" ? [now.precision, now.precision] : [404, 404],
  )
  return now
}

/** What the browser shows on the profile it has open, once its content is in. */
async function onPage(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAME)
  return shown(await page.getByRole("main").innerText())
}

async function signedInEditor(page: Page, name: string) {
  const editor = await account(name)
  cleanups.push(editor.remove)
  await ownClientIp(page)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
}

/** Fills the precision form on the listing's admin page (open already) and sends it. */
async function sendPrecision(page: Page, to: Precision) {
  const form = page.getByRole("region", { name: "Map precision" })
  await form.getByLabel("Show this listing at").selectOption({ label: LABEL[to] })
  await form.getByLabel("Reason").fill(`Freshness check: ${to}`)
  await form.getByRole("button", { name: "Change precision" }).click()
}

async function precision(page: Page, to: Precision) {
  await page.goto(`/admin/listings/${shop}`)
  await sendPrecision(page, to)
  await expect(page.getByRole("status")).toHaveText("Precision changed.")
}

async function editorPage(browser: Browser, name: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  cleanups.push(() => context.close())
  const page = await context.newPage()
  await signedInEditor(page, name)
  await page.goto(`/admin/listings/${shop}`)
  return page
}

test("two quick changes show at once on both servers: cold, warm, direct load, link, reload, Back and Forward", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000)
  await signedInEditor(page, "fresh")

  // Cold: no server has rendered the profile since the listing was made.
  await precision(page, "city")
  expect((await bothServeCommitted(request)).precision).toBe("city")

  // Warm, then two changes back to back: the second shows, on both servers.
  await page.goto(PROFILE)
  expect(await onPage(page)).toBe("city")
  await precision(page, "hidden")
  await precision(page, "exact")
  expect((await bothServeCommitted(request)).precision).toBe("exact")

  // A direct load, the admin page's link (a client navigation), a reload.
  await page.goto(PROFILE)
  expect(await onPage(page)).toBe("exact")
  await precision(page, "city")
  await page.getByRole("link", { name: "View the public profile" }).click()
  await expect(page).toHaveURL(new RegExp(`${PROFILE}$`))
  expect(await onPage(page)).toBe("city")
  await page.reload()
  expect(await onPage(page)).toBe("city")

  // Back, a change in another tab, Forward: history may show the page as this tab last saw it, never anything older,
  // and a reload shows the change.
  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/admin/listings/${shop}(\\?|$)`))
  const tab = await page.context().newPage()
  await precision(tab, "hidden")
  await tab.close()
  await page.goForward()
  await expect(page).toHaveURL(new RegExp(`${PROFILE}$`))
  const forward = await onPage(page)
  test
    .info()
    .annotations.push({ type: "Forward after a change in another tab", description: forward })
  expect(["city", "hidden"]).toContain(forward)
  await page.reload()
  expect(await onPage(page)).toBe("hidden")
  await bothServeCommitted(request)
})

test("overlapping changes: on one field the later one is refused, on two fields both apply; the profile shows the result", async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000)
  await admin.query("update public.shops set location_precision = 'exact' where id = $1", [shop])
  const [first, second] = [await editorPage(browser, "slow"), await editorPage(browser, "fast")]

  // Same field, the slow request first: both editors saw "exact". The first's request reaches the server only after the
  // second's change is done, so the database refuses it (the form says what it saw) and the second's value stays.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await first.route(
    (url) => url.pathname === `/admin/listings/${shop}`,
    async (route: Route) => {
      if (route.request().method() === "POST") await held
      await route.continue()
    },
  )
  await sendPrecision(first, "city")
  await sendPrecision(second, "hidden")
  await expect(second.getByRole("status")).toHaveText("Precision changed.")
  release()
  await expect(first.getByRole("main")).toContainText(CONFLICT)
  expect((await bothServeCommitted(request)).precision).toBe("hidden")
  await first.unrouteAll()

  // Two fields at the same moment: a precision change and an editor's check. Neither is lost.
  await first.goto(`/admin/listings/${shop}`)
  await second.goto(`/admin/listings/${shop}`)
  const digital = first.getByRole("region", { name: "Capabilities" }).getByRole("listitem").filter({
    hasText: "Digital",
  })
  await digital.getByLabel("Evidence link").fill("https://example.com/digital-press")
  await Promise.all([
    digital.getByRole("button", { name: "Check against evidence" }).click(),
    sendPrecision(second, "city"),
  ])
  await expect(first.getByRole("status")).toContainText("Checked.")
  await expect(second.getByRole("status")).toHaveText("Precision changed.")
  const now = await bothServeCommitted(request)
  expect(now).toMatchObject({ precision: "city", checked: true })
  for (const origin of ["", OTHER])
    expect(await (await request.get(origin + PROFILE)).text()).toContain("Editor checked")
})

test("a late, older response never replaces a newer page", async ({ browser }) => {
  test.setTimeout(150_000)
  await admin.query("update public.shops set location_precision = 'exact' where id = $1", [shop])
  const page = await editorPage(browser, "visitor")
  const other = await page.context().newPage()
  await other.goto(`/admin/listings/${shop}`)

  // The first navigation to the profile is rendered at once (still "exact") and its answer held back.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let rendered = () => {}
  const fetched = new Promise<void>((resolve) => (rendered = resolve))
  let first = true
  await page.route(
    (url) => url.pathname === PROFILE && url.searchParams.has("_rsc"),
    async (route: Route) => {
      if (!first || route.request().headers()["next-router-prefetch"]) return route.continue()
      first = false
      const response = await route.fetch()
      rendered()
      await held
      await route.fulfill({ response })
    },
  )
  await page.getByRole("link", { name: "View the public profile" }).click()
  await fetched

  // Meanwhile the listing changes, and the visitor goes elsewhere and back to the profile: that answer is "city".
  await precision(other, "city")
  await page.getByRole("link", { name: "All listings" }).click()
  await expect(page).toHaveURL(/\/admin\/listings$/)
  await page.goBack() // the same document throughout, so the held answer still has a page to land in
  await expect(page).toHaveURL(new RegExp(`/admin/listings/${shop}$`))
  await page.getByRole("link", { name: "View the public profile" }).click()
  await expect(page).toHaveURL(new RegExp(`${PROFILE}$`))
  expect(await onPage(page)).toBe("city")

  // The held, older answer arrives last and changes nothing.
  release()
  await page.waitForTimeout(1_000)
  expect(await onPage(page)).toBe("city")
})

test("a suppression holds through a change made meanwhile; the restore shows the latest", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000)
  await admin.query("update public.shops set location_precision = 'exact' where id = $1", [shop])
  await signedInEditor(page, "suppress")
  await page.goto(PROFILE)
  expect(await onPage(page)).toBe("exact")
  await served(request) // both servers have rendered it

  await page.goto(`/admin/listings/${shop}`)
  await page.getByRole("region", { name: "Status" }).getByLabel("Reason").fill("Freshness check")
  await page.getByRole("button", { name: "Suppress", exact: true }).click()
  await page.getByRole("alertdialog").getByRole("button", { name: "Suppress listing" }).click()
  await expect(page.getByRole("status")).toHaveText(
    "Suppressed. The listing is gone from every public page.",
  )
  expect((await bothServeCommitted(request)).status).toBe("suppressed")

  // A change while suppressed publishes nothing.
  await precision(page, "city")
  expect(await bothServeCommitted(request)).toMatchObject({
    status: "suppressed",
    precision: "city",
  })

  await page.goto(`/admin/listings/${shop}`)
  await page.getByRole("region", { name: "Status" }).getByLabel("Reason").fill("Freshness check")
  await page.getByRole("button", { name: "Restore", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Restored. The listing is public again.")
  expect(await bothServeCommitted(request)).toMatchObject({
    status: "published",
    precision: "city",
  })
  await page.goto(PROFILE)
  expect(await onPage(page)).toBe("city")
})
