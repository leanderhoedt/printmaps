import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow, once } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 52 (FR-036; TEST-SEAMS S10; demo: "Upload invalid.csv and valid.csv in /admin and read the dry-run
// preview"): an editor names the source, checks each fixture file and reads every row's problems or possible
// duplicates; the atlas does not change. Accessible and without overflow at every width, light and dark.
const DOMAIN = "imports-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
test.afterAll(end)

test("an editor checks a CSV file: one problem per bad row, duplicates named, nothing imported", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(240_000)
  const editor = await account("importer")
  // What an import of these files could have made: their listings and this source (other specs add and remove their own
  // listings in parallel, so the totals would move).
  const count = async () =>
    (
      await admin.query<{ n: string }>(
        `select (select count(*) from public.shops where name like 'Demo Import %' or name like 'Demo Invalid %')
              + (select count(*) from public.sources where name = 'Demo import fixtures') as n`,
      )
    ).rows[0]!.n
  const before = await count()
  try {
    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    await page.getByRole("link", { name: "Import a dataset" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Import a dataset")

    const source = page.getByRole("group", { name: "Where the data comes from" })
    await source.getByLabel("Source name").fill("Demo import fixtures")
    await source.getByLabel("Kind of source").selectOption("other")
    await source.getByLabel("Licence").fill("Test fixtures, no licence needed")
    await source.getByLabel("How it was obtained").fill("Written for the tests")
    await source.getByLabel("Date obtained").fill("2099-01-01")
    await source.getByLabel("Attribution").fill("Print Shop Atlas tests")
    await source.getByLabel("Allowed use").fill("Labelled synthetic rows, written for these tests.")
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/import/invalid.csv")
    await page.getByRole("button", { name: "Check the file" }).click()

    // A capture date after today is refused; the file is still checked.
    await expect(
      source.getByText("Give the date the data was obtained, today or earlier."),
    ).toBeVisible()
    await expect(source.getByLabel("Date obtained")).toHaveAttribute("aria-invalid", "true")
    const status = page.getByRole("status").filter({ hasText: "rows:" })
    await expect(status).toHaveText(
      "6 rows: 0 ready, 6 with problems, 0 possible duplicates. Nothing has been imported or changed.",
    )
    const rows = page.getByRole("table").getByRole("row")
    for (const [n, text] of [
      [2, "No name."],
      [3, "Website: “not a website” is not a public http or https address."],
      [4, "Latitude and longitude look swapped: the other way round, the point is in Belgium."],
      [5, "The map point is outside Belgium, the country of Ghent."],
      [6, "Description: starts with =, like a spreadsheet formula. Shown as text and never run"],
      [7, "Postal code 2000 is not in Ghent."],
    ] as const)
      await expect(
        rows.filter({ has: page.getByRole("cell", { name: String(n), exact: true }) }),
      ).toContainText(text)

    // valid.csv: six rows, the one that may be D01 says so; the columns were read from its header.
    await source.getByLabel("Date obtained").fill("2026-11-01")
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/import/valid.csv")
    await page.getByRole("button", { name: "Check the file" }).click()
    await expect(status).toContainText("6 rows:")
    await expect(status).toContainText("0 with problems")
    await expect(
      source.getByText("Give the date the data was obtained, today or earlier."),
    ).toBeHidden()
    await expect(
      rows.filter({ has: page.getByRole("cell", { name: "5", exact: true }) }),
    ).toContainText(
      "May be the same business as Demo Print House 01 (Published): same website, same name, legal form aside.",
    )
    const columns = page.getByRole("group", { name: "Columns" })
    await expect(columns.getByLabel("Name")).toHaveValue("0")
    await expect(columns.getByLabel("Capabilities")).toHaveValue("9")
    // Without the name's column the file is not read; choosing it again reads it.
    await columns.getByLabel("Name").selectOption("")
    await page.getByRole("button", { name: "Check the file" }).click()
    await expect(columns.getByText("Choose the columns for the name and the place.")).toBeVisible()
    await columns.getByLabel("Name").selectOption("0")
    await page.getByRole("button", { name: "Check the file" }).click()
    await expect(status).toContainText("6 rows:")

    for (const colorScheme of ["light", "dark"] as const)
      for (const width of [360, 390, 768, 1280, 1440]) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await expectNoOverflow(page)
        await expectAccessible(page)
      }

    // Ticket 64, gap test G10 (finding F3): before the script loads, the form posts; the source never goes into the URL.
    const noScript = await page
      .context()
      .browser()!
      .newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() })
    try {
      const plain = await noScript.newPage()
      await plain.goto("/admin/imports")
      await expect(plain.locator("form#import-form")).toHaveAttribute("method", "post")
      // Every required field filled, so the browser submits (its own validation would stop it otherwise).
      await plain.getByLabel("Source name").fill("G10 source name")
      await plain.getByLabel("Kind of source").selectOption("other")
      await plain.getByLabel("Licence").fill("G10 licence")
      await plain.getByLabel("How it was obtained").fill("G10 obtained")
      await plain.getByLabel("Date obtained").fill("2026-11-01")
      await plain.getByLabel("Attribution").fill("G10 attribution")
      await plain.getByLabel("Allowed use").fill("G10 allowed use")
      await plain.getByLabel("CSV file").setInputFiles("tests/fixtures/import/invalid.csv")
      const sent = plain.waitForRequest((r) => new URL(r.url()).pathname === "/admin/imports")
      await plain.getByRole("button", { name: "Check the file" }).click()
      const submitted = await sent
      expect(submitted.method()).toBe("POST")
      expect(submitted.url()).not.toContain("G10")
      await plain.waitForLoadState()
      expect(plain.url()).not.toContain("G10")
      expect(new URL(plain.url()).search).toBe("")
    } finally {
      await noScript.close()
    }
    expect(await count()).toBe(before)
  } finally {
    await editor.remove()
  }
})

// Geo-expansion ticket 08 (ADR-0012 §10): an optional country column. "Bergen" is both Mons's Dutch name and a Dutch
// municipality; labelled fixture places this test adds and deletes.
test("a country column reads Bergen as the Dutch place; without it the row is flagged", async ({
  page,
}, info) => {
  once(info)
  test.setTimeout(180_000)
  const editor = await account("countries")
  const slugs = ["e2e-mons", "e2e-bergen-nl"]
  try {
    for (const [slug, country, name, aliases] of [
      [slugs[0], "BE", "Mons", ["Bergen"]],
      [slugs[1], "NL", "Bergen", []],
    ] as const)
      await admin.query(
        `insert into public.places (slug, country, name_en, name_nl, aliases, municipality, reference_point,
                                    land_area_km2, source_id)
         values ($1, $2, $3, $3, $4, $3, 'SRID=4326;POINT(4.7 52.6)', 10, 'b0000000-0000-4000-8000-000000000002')`,
        [slug, country, name, aliases],
      )
    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    await page.goto("/admin/imports")
    const source = page.getByRole("group", { name: "Where the data comes from" })
    await source.getByLabel("Source name").fill("Demo country fixtures")
    await source.getByLabel("Kind of source").selectOption("other")
    await source.getByLabel("Licence").fill("Test fixtures, no licence needed")
    await source.getByLabel("How it was obtained").fill("Written for the tests")
    await source.getByLabel("Date obtained").fill("2026-11-01")
    await source.getByLabel("Attribution").fill("Print Shop Atlas tests")
    await source.getByLabel("Allowed use").fill("Labelled synthetic rows, written for these tests.")
    await page.getByLabel("CSV file").setInputFiles({
      name: "bergen.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "name,place,country\nDemo Country NL,Bergen,NL\nDemo Country Without,Bergen,\n",
      ),
    })
    await page.getByRole("button", { name: "Check the file" }).click()
    await expect(page.getByRole("status").filter({ hasText: "rows:" })).toContainText(
      "2 rows: 1 ready, 1 with problems",
    )
    const columns = page.getByRole("group", { name: "Columns" })
    await expect(columns.getByLabel("Country")).toHaveValue("2")
    const row = (n: number) =>
      page
        .getByRole("table")
        .getByRole("row")
        .filter({ has: page.getByRole("cell", { name: String(n), exact: true }) })
    await expect(row(2)).toContainText("Bergen, Netherlands")
    await expect(row(2)).toContainText("Ready")
    await expect(row(3)).toContainText("does not name one place")
    await expect(row(3)).toContainText("Mons, Belgium")
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expectNoOverflow(page)
      await expectAccessible(page)
    }
  } finally {
    await admin.query("delete from public.places where slug = any($1)", [slugs])
    await editor.remove()
  }
})
