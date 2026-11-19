import type { APIRequestContext, Browser, Page, Route } from "@playwright/test"

import { expect, guardContext, test } from "./fixtures"
import { OTHER_SERVER, sendPrecision as send } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 102 (FR-048, the privacy promise; owner 2026-11-19: "Reproduce deterministically"): a change to a listing shows
// on its profile at once, on both e2e servers, however a visitor arrives. This project's server (:3101) runs with its
// wall clock behind its monotonic clock (playwright.config.ts; why: ADR-0007 amendment of 2026-11-19); :3100 is a
// second server process with its own memory. Every check compares the profile with what the database committed.
const DOMAIN = "freshness-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const stamp = Date.now()
const NAME = `Demo Freshness ${stamp}`
const SLUG = NAME.toLowerCase().replace(/\W+/g, "-")
const PROFILE = `/shops/${SLUG}`
type Precision = "exact" | "city" | "hidden"
const CONFLICT = "Someone changed this listing a moment ago."
/** The profile's last section: once it is in, the whole profile is (one streamed part). */
const END = "Share this profile"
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

test.beforeEach(async () => {
  await admin.query(
    `update public.shops set location_precision = 'exact', listing_status = 'published' where id = $1`,
    [shop],
  )
  // Test 2's check undone, so every test starts from the same listing (also under --repeat-each).
  await admin.query("delete from public.capability_checks where shop_id = $1", [shop])
  await admin.query(
    `update public.shop_capabilities set evidence_level = 'owner_declared', confirmed_at = '2026-09-01',
       source_id = null where shop_id = $1`,
    [shop],
  )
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

/** The precision a whole profile's text shows; a profile that is not all there is an error, never "exact". */
function shown(text: string): Precision {
  if (!text.includes(NAME) || !text.includes(END)) throw new Error("not the whole profile")
  return text.includes("Shown at city level")
    ? "city"
    : text.includes("The exact address isn't public.")
      ? "hidden"
      : "exact"
}

/** The profile as each server answers it now: this project's (:3101) and the other (:3100). */
async function served(request: APIRequestContext) {
  const out: (Precision | number)[] = []
  for (const origin of ["", OTHER_SERVER]) {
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

/** What the browser shows on the profile it has open, once all of it is in. */
async function onPage(page: Page) {
  await expect(page.getByRole("heading", { name: END })).toBeVisible()
  return shown(await page.getByRole("main").innerText())
}

/** The link preview's image, as both servers draw it now. */
async function previews(request: APIRequestContext) {
  const out: string[] = []
  for (const origin of ["", OTHER_SERVER]) {
    const response = await request.get(`${origin}${PROFILE}/opengraph-image`)
    expect(response.status()).toBe(200)
    out.push(Buffer.from(await response.body()).toString("base64"))
  }
  return out
}

async function signedInEditor(page: Page, name: string) {
  const editor = await account(name)
  cleanups.push(editor.remove)
  await signInByMail(page, editor.email)
  await page.goto("/admin/mfa")
  await enrol(page)
}

const sendPrecision = (page: Page, to: Precision) => send(page, to, `Freshness check: ${to}`)

async function precision(page: Page, to: Precision) {
  await page.goto(`/admin/listings/${shop}`)
  await sendPrecision(page, to)
  await expect(page.getByRole("status")).toHaveText("Precision changed.")
}

/** A second signed-in editor in a context of its own, under the same rules as the test's (fixtures.ts). */
async function secondEditor(browser: Browser) {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const check = await guardContext(context)
  cleanups.push(() => context.close())
  const page = await context.newPage()
  await signedInEditor(page, "second")
  await page.goto(`/admin/listings/${shop}`)
  return { page, check }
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
  page: first,
  browser,
  request,
}) => {
  test.setTimeout(180_000)
  await signedInEditor(first, "first")
  await first.goto(`/admin/listings/${shop}`)
  const { page: second, check } = await secondEditor(browser)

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

  // Two fields at the same moment: a precision change and an editor's check. Neither is lost, and the link preview
  // (which shows the capabilities' labels, not the precision) follows the check on both servers.
  // Byte for byte: one build and its bundled fonts draw the same image in both processes.
  const before = await previews(request)
  expect(before[1], "both servers draw the same preview").toBe(before[0])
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
  for (const origin of ["", OTHER_SERVER])
    expect(await (await request.get(origin + PROFILE)).text()).toContain("Editor checked")
  const after = await previews(request)
  expect(after[1], "both servers draw the same preview").toBe(after[0])
  expect(after[0], "the preview follows the editor's check").not.toBe(before[0])
  check()
})

test("a late, older response never replaces a newer page", async ({ page }) => {
  test.setTimeout(150_000)
  await signedInEditor(page, "visitor")
  await page.goto(`/admin/listings/${shop}`)
  const other = await page.context().newPage()

  // The first navigation to the profile is rendered at once (still "exact") and its answer held back.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  let rendered = () => {}
  const fetched = new Promise<void>((resolve) => (rendered = resolve))
  let landed: (outcome: string) => void = () => {}
  const late = new Promise<string>((resolve) => (landed = resolve))
  let first = true
  const isProfileData = (url: URL) => url.pathname === PROFILE && url.searchParams.has("_rsc")
  await page.route(isProfileData, async (route: Route) => {
    if (!first || route.request().headers()["next-router-prefetch"]) return route.continue()
    first = false
    const response = await route.fetch()
    rendered()
    await held
    // The router may have dropped the request by now: then nothing late arrives, which is as good.
    await route.fulfill({ response }).then(
      () => landed("delivered"),
      () => landed("dropped by the router"),
    )
  })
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

  // The held, older answer arrives last and changes nothing. A page that took it would change within a frame or two of
  // its arrival; half a second is many.
  release()
  const outcome = await late
  test.info().annotations.push({ type: "The older answer", description: outcome })
  await page.waitForTimeout(500)
  expect(await onPage(page)).toBe("city")
  await page.unroute(isProfileData)
})

test("a suppression holds through a change made meanwhile; the restore shows the latest", async ({
  page,
  request,
}) => {
  test.setTimeout(150_000)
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

test("an editor's change, then the owner's at once: the profile shows both, on both servers", async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(150_000)
  const owner = await account("owner", false)
  cleanups.push(owner.remove)
  await admin.query(
    "insert into public.shop_memberships (shop_id, user_id, granted_by) values ($1, $2, 'e2e')",
    [shop, owner.id],
  )
  cleanups.push(() =>
    admin.query("delete from public.shop_memberships where shop_id = $1 and user_id = $2", [
      shop,
      owner.id,
    ]),
  )
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const check = await guardContext(context)
  cleanups.push(() => context.close())
  const ownerPage = await context.newPage()
  await signInByMail(ownerPage, owner.email)
  await ownerPage.goto(`/dashboard/shops/${shop}`)
  await signedInEditor(page, "editor-first")
  await page.goto(PROFILE)
  expect(await onPage(page)).toBe("exact") // rendered before both changes

  await precision(page, "city")
  await ownerPage.getByRole("button", { name: "Confirm details are current" }).click()
  await expect(ownerPage.getByRole("status")).toHaveText(
    "Thanks. Your profile shows today as the date you confirmed your details.",
  )
  const { today, confirmed } = (
    await admin.query<{ today: string; confirmed: string | null }>(
      `select to_char(current_date, 'DD Mon YYYY') as today,
              to_char(owner_confirmed_at, 'DD Mon YYYY') as confirmed
       from public.shops where id = $1`,
      [shop],
    )
  ).rows[0]!
  expect(confirmed).toBe(today)
  expect((await bothServeCommitted(request)).precision).toBe("city")
  for (const origin of ["", OTHER_SERVER])
    expect(await (await request.get(origin + PROFILE)).text(), origin).toContain(
      `details confirmed by the owner ${today}`,
    )
  check()
})
