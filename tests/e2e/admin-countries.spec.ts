import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Geo-expansion ticket 08 (ADR-0012 §10; FR-034): editors work one country at a time. Labelled BE and NL records of
// this test's own: each admin queue and the report filter by country in the URL, and a claim shows its listing's
// country's evidence guidance (docs/operations/CLAIM-EVIDENCE.md). Staff only: signed out, a filtered queue is a 404.
const { admin, account, end } = staffAccounts("admin-countries-e2e.example.test")
test.afterAll(end)

test("an editor filters the queues to the Netherlands and reads each country's evidence guidance", async ({
  page,
}, info) => {
  test.setTimeout(180_000)
  const tag = `${info.project.name}-${Date.now()}`
  const editor = await account(`countries-${info.project.name}`)
  const claimant = await account(`claimant-${info.project.name}`, false)
  const records = { shops: [] as string[], claims: {} as Record<string, string> }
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
    // The queues with nothing of this test's: the filter holds in the URL and shows the country chosen.
    for (const path of ["/admin/media", "/admin/imports"]) {
      await page.goto(`${path}?country=NL`)
      await expect(netherlands).toHaveAttribute("aria-current", "page")
      await checkPage()
    }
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
  } finally {
    await admin.query("delete from public.submissions where shop_name like $1", [`%${tag}`])
    await admin.query("delete from public.shops where id = any($1::uuid[])", [records.shops])
    await claimant.remove()
    await editor.remove()
  }
})
