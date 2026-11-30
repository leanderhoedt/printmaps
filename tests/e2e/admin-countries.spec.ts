import { randomUUID } from "node:crypto"

import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Geo-expansion ticket 08 (ADR-0012 §10; FR-034): editors work one country at a time. Labelled BE and NL records of
// this test's own: each admin queue and the report filter by country in the URL, a record's page leads back to the
// filter it came from, and a claim shows its listing's country's evidence guidance
// (docs/operations/CLAIM-EVIDENCE.md). Staff only: signed out or signed in without a role, a filtered queue is a 404.
const { admin, account, end } = staffAccounts("admin-countries-e2e.example.test")
test.afterAll(end)

test("an editor filters the queues to the Netherlands and reads each country's evidence guidance", async ({
  page,
}, info) => {
  test.setTimeout(180_000)
  const tag = `${info.project.name}-${Date.now()}`
  const editor = await account(`countries-${info.project.name}`)
  const claimant = await account(`claimant-${info.project.name}`, false)
  const records = {
    shops: [] as string[],
    sources: [] as string[],
    batches: [] as string[],
    claims: {} as Record<string, string>,
  }
  const name = (kind: string, code: string) => `Demo Country ${kind} ${code} ${tag}`
  try {
    for (const [code, place] of [
      ["BE", "ghent"],
      ["NL", "rotterdam"],
    ] as const) {
      const placeId = (await admin.query("select id from public.places where slug = $1", [place]))
        .rows[0]!.id
      const shop = (
        await admin.query<{ id: string }>(
          `insert into public.shops (slug, name, place_id, location_precision, listing_status, is_demo)
           values ($1, $2, $3, 'city', 'draft', true) returning id`,
          [`demo-country-${code.toLowerCase()}-${tag}`, name("Shop", code), placeId],
        )
      ).rows[0]!.id
      records.shops.push(shop)
      // A waiting image (no stored file: only the queue's entry matters here) and an import batch of the listing.
      await admin.query(
        `insert into public.media_assets (shop_id, kind, object_key, content_type, bytes, width, height, sha256,
                                          file_name, alt_text)
         values ($1, (enum_range(null::public.media_kind))[1], $2, 'image/png', 100, 10, 10, repeat('a', 64),
                 'demo.png', 'Labelled synthetic image')`,
        [shop, `${randomUUID()}.png`],
      )
      const source = (
        await admin.query<{ id: string }>(
          `insert into public.sources (source_type, name, license, attribution)
           values ('other', $1, 'Test fixtures', 'Print Shop Atlas tests') returning id`,
          [name("Source", code)],
        )
      ).rows[0]!.id
      records.sources.push(source)
      const batch = (
        await admin.query<{ id: string }>(
          `insert into public.import_batches (source_id, file_sha256, created_by, created)
           values ($1, repeat('b', 64), $2, 1) returning id`,
          [source, claimant.id],
        )
      ).rows[0]!.id
      records.batches.push(batch)
      await admin.query("update public.shops set import_batch_id = $1 where id = $2", [batch, shop])
      records.claims[code] = (
        await admin.query<{ id: string }>(
          "insert into public.claims (shop_id, user_id, role) values ($1, $2, 'owner') returning id",
          [shop, claimant.id],
        )
      ).rows[0]!.id
      await admin.query(
        `insert into public.reports (shop_id, kind, details)
         values ($1, 'report_problem', 'Labelled synthetic report for the country filter.')`,
        [shop],
      )
      // Past its 14 days, so the report's stale queue lists it.
      await admin.query(
        `insert into public.submissions (shop_name, name_key, place_id, identification, created_at)
         values ($1, $1, $2, 'Labelled synthetic nomination', now() - interval '20 days')`,
        [name("Nominee", code), placeId],
      )
    }

    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    const main = page.getByRole("main")
    const filter = page.getByRole("navigation", { name: "Filter by country" })
    const netherlands = filter.getByRole("link", { name: /^Netherlands \(\d+\)$/ })
    const checkPage = async () => {
      await expectAccessible(page)
      await expectNoOverflow(page)
    }

    for (const [path, kind] of [
      ["/admin/nominations", "Nominee"],
      ["/admin/claims", "Shop"],
      ["/admin/reports", "Shop"],
      ["/admin/listings", "Shop"],
      ["/admin/media", "Shop"],
      ["/admin/imports", "Source"],
    ] as const) {
      await page.goto(path)
      await expect(main).toContainText(name(kind, "BE"))
      await netherlands.click()
      await expect(page).toHaveURL(new RegExp(`${path}\\?country=NL$`))
      await expect(netherlands).toHaveAttribute("aria-current", "page")
      await expect(main).toContainText(name(kind, "NL"))
      await expect(main).not.toContainText(name(kind, "BE"))
      await checkPage()
    }
    // A record opened from a filtered queue leads back to that filter.
    for (const [path, review, back] of [
      ["/admin/nominations", `Review ${name("Nominee", "NL")}`, "All nominations"],
      ["/admin/claims", `Review the claim on ${name("Shop", "NL")} by`, "All claims"],
      [
        "/admin/reports",
        `Review the report on ${name("Shop", "NL")}`,
        "All corrections and reports",
      ],
    ] as const) {
      await page.goto(`${path}?country=NL`)
      await main.getByRole("link", { name: review }).click()
      await expect(page).toHaveURL(/\/[0-9a-f-]{36}\?country=NL$/)
      await page.getByRole("link", { name: back }).click()
      await expect(page).toHaveURL(new RegExp(`${path}\\?country=NL$`))
    }
    // After a decision too.
    await main.getByRole("link", { name: `Review the report on ${name("Shop", "NL")}` }).click()
    await page.getByLabel("Reason", { exact: true }).fill("Labelled synthetic decision")
    await page.getByRole("button", { name: "Reject" }).click()
    await expect(page).toHaveURL(/\?done=rejected&country=NL$/)
    await expect(page.getByRole("link", { name: "All corrections and reports" })).toHaveAttribute(
      "href",
      "/admin/reports?country=NL",
    )
    await page.goto("/admin/report")
    await expect(main).toContainText(name("Nominee", "BE"))
    await netherlands.click()
    await expect(page).toHaveURL(/\/admin\/report\?country=NL$/)
    await expect(main).toContainText(name("Nominee", "NL"))
    await expect(main).not.toContainText(name("Nominee", "BE"))
    await checkPage()

    for (const [code, country, link] of [
      ["NL", "Netherlands", "Search the Business Register"],
      ["BE", "Belgium", "CBE Public Search"],
    ] as const) {
      await page.goto(`/admin/claims/${records.claims[code]}`)
      const guidance = page.getByRole("region", { name: `Evidence in ${country}` })
      await expect(guidance.getByRole("link", { name: link })).toBeVisible()
      await expect(guidance).toContainText("A person decides.")
      await checkPage()
    }

    await page.context().clearCookies()
    expect((await page.goto("/admin/nominations?country=NL"))?.status()).toBe(404)
    await signInByMail(page, claimant.email) // signed in, no role
    expect((await page.goto("/admin/nominations?country=NL"))?.status()).toBe(404)
  } finally {
    await admin.query("delete from public.submissions where shop_name like $1", [`%${tag}`])
    await admin.query("delete from public.shops where id = any($1::uuid[])", [records.shops])
    await admin.query("delete from public.import_batches where id = any($1::uuid[])", [
      records.batches,
    ])
    await admin.query("delete from public.sources where id = any($1::uuid[])", [records.sources])
    await claimant.remove()
    await editor.remove()
  }
})
