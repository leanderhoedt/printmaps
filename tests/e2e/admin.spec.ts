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
    for (const path of [
      "/admin",
      "/admin/mfa",
      "/admin/forbidden",
      "/admin/anything",
      "/admin/nominations", // ticket 32
    ]) {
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
  // About 200 axe scans in one browser (listings, nominations, claims and reports): over a minute on an idle machine,
  // so up to five under load.
  test.setTimeout(300_000)
  const editor = await account("widths")
  const widths = [360, 390, 768, 1280, 1440]
  // Two nominations to look at (ticket 32), long enough to test the wrapping; read only, deleted at the end.
  const WAITING = `Demo Widths Drukkerij en Grafisch Atelier Vandenbroucke ${Date.now()}`
  const DECIDED = `Demo Widths Declined ${Date.now()}`
  const filed = await admin.query<{ id: string; shop_name: string }>(
    `insert into public.submissions (shop_name, name_key, place_id, website, identification, context, status,
       decided_at, decided_by, decision_reason, internal_note)
     select n.name, lower(n.name), p.id,
            -- D01's website, so ticket 37's candidates list has a row
            case n.status when 'pending' then 'https://www.demo-print-house-01.example/' end,
            repeat('Corner of the market square, next to the bakery. ', 8),
            'https://example.test/' || repeat('very-long-path-segment-', 6), n.status::public.submission_status,
            n.decided, n.by, n.reason, n.note
     from public.places p, (values
       ($1::text, 'pending', null::timestamptz, null::uuid, null::text, null::text),
       ($2::text, 'rejected', now(), $3::uuid, 'We could not find a print shop there', 'Internal: same sender')
     ) as n(name, status, decided, by, reason, note)
     where p.slug = 'ghent' returning id, shop_name`,
    [WAITING, DECIDED, editor.id],
  )
  const idOf = (name: string) => filed.rows.find((r) => r.shop_name === name)!.id
  const claimants = [
    `waiting-${Date.now()}@${DOMAIN}`,
    `rejected-${Date.now()}@${DOMAIN}`,
    `override-${Date.now()}@${DOMAIN}`,
  ]
  const [waiting, decided] = [idOf(WAITING), idOf(DECIDED)]
  const reports: string[] = []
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
    // Ticket 32: a draft just approved from a nomination, and a publish whose "profile live" mail failed.
    await page.goto(
      "/admin/listings/d0000000-0000-4000-8000-000000000017?done=approved&notice=failed",
    )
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
    // Ticket 32: the nominations queue, a waiting nomination with its error state, and a decided one with its note.
    await page.goto("/admin/nominations")
    await sweep("Nominations")
    await page.goto(`/admin/nominations/${waiting}?error=invalid`)
    // Ticket 37: the candidates, each with its status and reasons.
    await expect(
      page.getByRole("region", { name: "Possible duplicates" }).getByRole("listitem"),
    ).toHaveText(["Demo Print House 01 · Published listing · same website"])
    await sweep(WAITING)
    await page.goto(`/admin/nominations/${decided}?done=rejectedSent`)
    await sweep(DECIDED)
    // Ticket 39: the claims queue, a waiting claim with its override error, a rejected one with its note, and one
    // approved over an earlier owner, ended since. On D3, which no other e2e claims; read only, deleted below.
    const claims = await admin.query<{ id: string; status: string }>(
      `with u as (insert into auth."user" (email, "emailVerified")
                  values ($1, true), ($2, true), ($3, true) returning id, email)
       insert into public.claims (shop_id, user_id, role, notes, status, decided_at, decided_by, decision_reason,
                                  internal_note, override_reason, ended_at)
       select 'd0000000-0000-4000-8000-000000000003', u.id, 'owner',
              repeat('We print flyers and business cards in the back room. ', 6),
              case u.email when $1 then 'pending' when $2 then 'rejected' else 'approved'
              end::public.claim_request_status,
              case when u.email <> $1 then now() end, case when u.email <> $1 then $4::uuid end,
              case when u.email <> $1 then 'We could not link you to the shop' end,
              case when u.email = $2 then 'Internal: same address as a spam report' end,
              case when u.email = $3 then 'The previous owner sold the shop' end,
              case when u.email = $3 then now() end
       from u returning id, status`,
      [claimants[0], claimants[1], claimants[2], editor.id],
    )
    const claimOf = (status: string) => claims.rows.find((c) => c.status === status)!.id
    await page.goto("/admin/claims")
    await sweep("Claims")
    await page.goto(`/admin/claims/${claimOf("pending")}?error=needs_override`)
    await sweep("Demo Offset Works 03")
    await page.goto(`/admin/claims/${claimOf("rejected")}?done=rejectedSent`)
    await sweep("Demo Offset Works 03")
    await page.goto(`/admin/claims/${claimOf("approved")}?done=approvedFailed`)
    await expect(page.getByRole("main")).toContainText(
      "Ownership overridden: The previous owner sold",
    )
    await sweep("Demo Offset Works 03")
    // Ticket 38: the reports queue, a waiting correction with its error state and markup sent as text, and an applied
    // one with its revision and note. On D2, which no other e2e reports on; read only, deleted below.
    const filedReports = await admin.query<{ id: string; status: string }>(
      `insert into public.reports (shop_id, kind, field, suggested_value, evidence_url, details, status,
                                   decided_at, decided_by, decision_reason, internal_note)
       values ($1, 'correction', 'website', 'https://riso-studio-02.example/' || repeat('long-path-segment-', 6),
               'https://riso-studio-02.example/contact', $2, 'pending', null, null, null, null),
              ($1, 'correction', 'name', 'Demo Riso Studio Zwei', null, null, 'approved', now(), $3,
               'Matches the shop sign', 'Internal: phoned the shop')
       returning id, status`,
      [
        "d0000000-0000-4000-8000-000000000002",
        `<script>alert("widths")</script> ${"Long note. ".repeat(20)}`,
        editor.id,
      ],
    )
    reports.push(...filedReports.rows.map((r) => r.id))
    const reportOf = (status: string) => filedReports.rows.find((r) => r.status === status)!.id
    await admin.query(
      `insert into public.shop_revisions (shop_id, field, before, after, report_id, actor)
       values ($1, 'name', 'Demo Riso Studio 02', 'Demo Riso Studio Zwei', $2, $3)`,
      ["d0000000-0000-4000-8000-000000000002", reportOf("approved"), editor.id],
    )
    await page.goto("/admin/reports")
    await sweep("Corrections and reports")
    await page.goto(`/admin/reports/${reportOf("pending")}?error=invalid`)
    await expect(page.getByRole("main")).toContainText('<script>alert("widths")</script>')
    await sweep("Demo Riso Studio 02")
    await page.goto(`/admin/reports/${reportOf("approved")}?done=applied`)
    await expect(page.getByRole("main")).toContainText(
      "Changed Name from “Demo Riso Studio 02” to “Demo Riso Studio Zwei”.",
    )
    await sweep("Demo Riso Studio 02")
    // Ticket 44: the activity counts. Known counts on days no test of this run writes (3 and 10 days ago, UTC; every
    // event is recorded on its own day): the day's row and the week before show exactly them, and the north-star proxy
    // adds a profile from a search and map clicks. The local database keeps what earlier runs recorded, so the days the
    // page reads back (1 to 13 days ago, never today, which other tests write now) are emptied first.
    await admin.query(
      `delete from public.activity_counts
       where day between (now() at time zone 'utc')::date - 13 and (now() at time zone 'utc')::date - 1`,
    )
    const seeded = await admin.query<{ day: string }>(
      `insert into public.activity_counts (day, event, dimension, count)
       select (now() at time zone 'utc')::date - d, e, dim, n
       from (values (3, 'search_performed', 'results', 7), (3, 'profile_opened', 'search', 4),
                    (3, 'external_shop_click', 'map', 2), (10, 'nomination_submitted', '', 5)) as v(d, e, dim, n)
       on conflict (day, event, dimension) do update set count = excluded.count
       returning to_char(day, 'YYYY-MM-DD') as day`,
    )
    try {
      await page.goto("/admin/activity")
      const day = seeded.rows[0]!.day
      const row = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name: day }) })
      await expect(row.getByRole("cell")).toHaveText(["7", "0", "4", "2", "6"]) // searches, filters, profiles, clicks, north star
      await expect(page.getByRole("listitem").filter({ hasText: "Nominations" })).toContainText(
        /7 days before: 5$/,
      )
      await sweep("Activity")
    } finally {
      await admin.query(
        `delete from public.activity_counts where day in ((now() at time zone 'utc')::date - 3,
           (now() at time zone 'utc')::date - 10)`,
      )
    }
    // Ticket 43: the social generator with a preview, and each template's PNG at its exact size; a download names its
    // file. Signed out, the image route is the ordinary 404 (Proxy).
    await page.goto(
      "/admin/social?template=printMap&size=post&place=ghent&process=digital&number=1",
    )
    await expect(page.getByRole("img", { name: /^The Print Map/ })).toBeVisible()
    await sweep("Social images")
    const pngSize = (body: Buffer) => [body.readUInt32BE(16), body.readUInt32BE(20)]
    for (const [query, size] of [
      ["template=printMap&size=post&place=ghent", [1080, 1350]],
      ["template=printMap&size=story&place=ghent", [1080, 1920]],
      ["template=printMap&size=link&place=ghent", [1200, 630]],
      ["template=finishing&size=post&finishing=foil", [1080, 1350]],
      ["template=spotlight&size=post&shop=demo-print-house-01&agreed=1", [1080, 1350]],
    ] as const) {
      const response = await page.request.get(`/admin/social/image?${query}`)
      expect(response.status(), query).toBe(200)
      expect(response.headers()["content-type"]).toBe("image/png")
      expect(pngSize(await response.body()), query).toEqual(size)
    }
    const download = await page.request.get(
      "/admin/social/image?template=printMap&size=post&place=ghent&download=1",
    )
    expect(download.headers()["content-disposition"]).toBe(
      'attachment; filename="print-map-ghent-1080x1350.png"',
    )
    expect(
      (
        await page.request.get(
          "/admin/social/image?template=printMap&size=story&place=ghent&headline=best%20printers",
        )
      ).status(),
    ).toBe(400) // words the brand never says (COPY §12)
    const signedOut = await page.context().browser()!.newContext()
    expect(
      (
        await signedOut.request.get(
          `${new URL(page.url()).origin}/admin/social/image?template=printMap&size=post&place=ghent`,
        )
      ).status(),
    ).toBe(404)
    await signedOut.close()
  } finally {
    await admin.query("delete from public.shop_revisions where report_id = any($1::uuid[])", [
      reports,
    ])
    await admin.query("delete from public.reports where id = any($1::uuid[])", [reports])
    await admin.query('delete from auth."user" where email = any($1)', [claimants]) // their claims go too
    await admin.query("delete from public.submissions where id = any($1::uuid[])", [
      [waiting, decided],
    ])
    await editor.remove()
  }
})
