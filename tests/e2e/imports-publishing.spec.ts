import { expect, test } from "./fixtures"
import { expectAccessible, expectNoOverflow } from "./helpers"
import { signInByMail } from "./mail"
import { enrol, staffAccounts } from "./staff"

// Ticket 57 (FR-036; TEST-SEAMS S10; demo: "Approve valid.csv, then roll the batch back"): an editor checks valid.csv,
// says the possible duplicate of D01 is a different business (ticket 95), imports the six rows as private drafts with the source on
// record, then rolls the batch back. It writes listings, so it runs in the `publishing` project, and deletes what it made.
const DOMAIN = "imports-publishing-e2e.example.test"
const { admin, account, end } = staffAccounts(DOMAIN)
const SOURCE = `Demo import journey ${Date.now()}`
test.use({ contextOptions: { reducedMotion: "reduce" } })

test.afterAll(async () => {
  const batches = `select b.id from public.import_batches b join public.sources o on o.id = b.source_id
                   where o.name = $1`
  await admin.query(`delete from public.shops where import_batch_id in (${batches})`, [SOURCE])
  await admin.query(`delete from public.import_batches where id in (${batches})`, [SOURCE])
  await admin.query("delete from public.sources where name = $1", [SOURCE])
  await end()
})

test("an editor imports valid.csv as drafts with its source, then rolls the batch back", async ({
  page,
}) => {
  test.setTimeout(150_000)
  const editor = await account("batch")
  try {
    await signInByMail(page, editor.email)
    await page.goto("/admin/mfa")
    await enrol(page)
    await page.goto("/admin/imports")
    const source = page.getByRole("group", { name: "Where the data comes from" })
    await source.getByLabel("Source name").fill(SOURCE)
    await source.getByLabel("Kind of source").selectOption("other")
    await source.getByLabel("Licence").fill("Test fixtures, no licence needed")
    await source.getByLabel("How it was obtained").fill("Written for the tests")
    await source.getByLabel("Date obtained").fill("2026-11-01")
    await source.getByLabel("Attribution").fill("Print Shop Atlas tests")
    await source.getByLabel("Allowed use").fill("Labelled synthetic rows, written for these tests.")
    await page.getByLabel("CSV file").setInputFiles("tests/fixtures/import/valid.csv")
    await page.getByRole("button", { name: "Check the file" }).click()
    await expect(page.getByRole("status").filter({ hasText: "rows:" })).toContainText(
      "1 possible duplicates",
    )

    // Row 5 may be D01: marked as another business, it is imported too (FR-022: a person decides).
    const row5 = page
      .getByRole("table")
      .getByRole("row")
      .filter({ has: page.getByRole("cell", { name: "5", exact: true }) })
    // Ticket 95: the editor says what it is; skipping is the default.
    const decision = row5.getByRole("combobox", { name: "Row 5: what is it?" })
    await expect(decision).toHaveValue("skip")
    await decision.selectOption("business")
    await page.getByRole("button", { name: "Import as drafts" }).click()
    await expect(page.getByRole("status").filter({ hasText: "Imported" })).toContainText(
      "Imported 6 rows as private drafts.",
    )
    const { rows } = await admin.query<{ name: string; listing_status: string }>(
      `select s.name, s.listing_status from public.shops s join public.import_batches b on b.id = s.import_batch_id
       join public.sources o on o.id = b.source_id where o.name = $1 order by s.name`,
      [SOURCE],
    )
    expect(rows).toHaveLength(6)
    expect(rows.every((r) => r.listing_status === "draft")).toBe(true)
    await expectAccessible(page)

    // The batch, with its source, and its rollback behind a confirmation.
    await page.reload()
    const batch = page
      .getByRole("region", { name: "Imported batches" })
      .getByRole("listitem")
      .filter({ hasText: SOURCE })
    await expect(batch).toContainText("6 created, 0 skipped · 1 decided by an editor")
    await batch.getByLabel("Reason for the rollback").fill("Wrong source file")
    await batch.getByRole("button", { name: "Roll back this batch" }).click()
    const dialog = page.getByRole("alertdialog", { name: "Roll back this batch?" })
    await dialog.getByRole("button", { name: "Roll back" }).click()
    await expect(page.getByRole("status")).toContainText("Rolled back.")
    await expect(
      page
        .getByRole("region", { name: "Imported batches" })
        .getByRole("listitem")
        .filter({ hasText: SOURCE }),
    ).toContainText("6 drafts deleted, 0 published listings suppressed.")
    expect(
      (
        await admin.query(
          `select 1 from public.shops s join public.import_batches b on b.id = s.import_batch_id
           join public.sources o on o.id = b.source_id where o.name = $1`,
          [SOURCE],
        )
      ).rowCount,
    ).toBe(0)
    // The batches list with a rolled-back batch, at every width, light and dark.
    for (const colorScheme of ["light", "dark"] as const)
      for (const width of [360, 390, 768, 1280, 1440]) {
        await page.emulateMedia({ colorScheme })
        await page.setViewportSize({ width, height: 900 })
        await expectNoOverflow(page)
        await expectAccessible(page)
      }
  } finally {
    await editor.remove()
  }
})
