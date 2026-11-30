# 08: Moderation by country

**Wave:** 1 · Benelux (needed before any country is authorized) · **Size:** M
**Status:** done (landed on lane `geo-08-moderation-by-country`; see docs/review/LANE-LOG.md). Reviewer names still owner's.
**Blocked by:** 01 (Country rules), 03 (Same-named places)
**Sources:** ADR-0012 §10 · D-084 §9 · FR-022 (moderation, duplicates by country) · FR-036 (imports) · claims (tickets 33,
39, 53) · the admin report and stale queue (ticket 58) · docs/05

**What to build:** Editors work one country at a time: nominations, claims, reports, privacy and removal requests,
listings, imports and the stale queue filter by country, with counts. An import can name each row's country. Each
country has written guidance on the evidence that proves a link to a business there, shown on its claims. Before a
country's publication is authorized, its review capacity is recorded: who can check its listing accuracy, ownership
evidence, corrections, privacy requests and source material, in which languages.

**Demo:** With labelled fixtures in BE and NL: filter the nominations queue to the Netherlands; import a CSV with a
`country` column where "Bergen" resolves to the Dutch place; open an NL claim and read the NL evidence guidance; read the
NL row of the review-capacity record.

## Boundaries
- **In:** a country filter (URL state, counts) on every admin queue and the admin report; a country for a nomination's
  place (the search's country, ADR-0012 §6); an optional `country` import
  column (ISO code or English name), resolving the place within it and flagging an ambiguous name without it;
  `app/admin/imports/actions.ts:92-94` no longer judging "today" in Brussels alone; `docs/operations/CLAIM-EVIDENCE.md`
  with a section per country, linked from that country's claim page; `docs/operations/REVIEW-CAPACITY.md`: per country,
  the people who review it and their languages, filled only with real people the owner names.
- **Out:** guidance for countries not yet in a wave (written in that wave's ticket).

## Owner blockers
- The names and languages of the reviewers per country. No editor or language expertise is invented; a qualified
  reviewer may use translation help, but consequential legal or evidentiary decisions get human verification.

## Acceptance criteria
- [x] Each admin queue and the admin report filter by country; staff-only, 404 for others as today.
- [x] The import preview resolves "Bergen" with `country = NL` and flags it without one (`tests/e2e/imports.spec.ts`).
- [x] A nomination's place resolves within a country (geo-expansion ticket 03 review): the form takes the country (a
      choice, defaulting to none), so a Benelux nomination with a bare postal code (`1000`) stays one place once a
      country sharing it (BG, SI, MK, CH) loads; without a country, a shared code lists its places labelled with their
      country, as today (tests with a fixture country sharing `1000`).
- [x] A date entered as today at 00:30 in Athens is accepted (test with a fixed clock).
- [x] BE, NL and LU have evidence guidance; the claim page shows the right section.
- [x] The review-capacity record exists, with an empty row meaning "not ready", and the authorization runbook (01) cites
      it as a precondition for `public`.

## Verification
- `pnpm test:integration` (imports, admin report); `pnpm test:e2e` (admin queues, imports, claims), axe on the admin
  pages.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** placed in Wave 1 and updated for D-084 §9 (review capacity before activation, no invented editors).
- **2026-11-30, implementation** (lane `geo-08-moderation-by-country`; not landed, no `/code-review` yet, migration 0055
  not on Neon).
  - **Filter (AC1):** `?country=XX` links with counts on nominations, claims, reports (removal and privacy requests are
    in that queue), listings, media, import batches, and the report with its stale queue. Filtering is server-side
    (`lib/country-filter.ts`, `lib/record-countries.ts`; migration 0055 `staff_record_countries`, `staff_report` and
    `staff_stale_queue` by country, as `atlas_reporter`). `/admin/privacy` is the access-request export form and
    `/admin/activity` holds no country, so neither has a filter. Evidence: `tests/e2e/admin-countries.spec.ts` (axe,
    overflow, signed-out 404; 1440 and 390), `tests/integration/moderation-by-country.test.ts`,
    `tests/unit/country-filter.test.ts`, `db/tests/public_access.test.sql`.
  - **Import (AC2):** optional `country` column (ISO code or English name); the preview shows what each place was read
    as. `tests/e2e/imports.spec.ts`, `tests/unit/import-rows.test.ts`, `tests/unit/places.test.ts`, integration above.
  - **Nomination (AC3):** optional country choice, none by default. `tests/integration/nominations.test.ts` (fixture
    Bulgaria sharing `1000`), `tests/e2e/add-shop.spec.ts`.
  - **Date (AC4):** "no later than today" means today at UTC+3, the latest time of any country in the rollout
    (ADR-0012 §1; nothing in scope is further east), in the app (`latestToday`) and in `import_apply` (migration 0056).
    Belgium's tomorrow is refused until late evening (21:00 UTC). `tests/unit/import-rows.test.ts` (00:30 Athens accepted;
    Belgian tomorrow refused at 12:00 UTC; winter and summer), integration above.
  - **Guidance (AC5):** `docs/operations/CLAIM-EVIDENCE.md`, shown on the claim page (not a legal assessment).
    `tests/unit/claim-evidence.test.tsx`, `tests/e2e/admin-countries.spec.ts`. The build traces the file into the claim
    page.
  - **Review capacity (AC6):** `docs/operations/REVIEW-CAPACITY.md`, every cell empty ("not ready"), cited by RUNBOOK
    "Country publication". `pnpm countries publication` does not enforce it.
  - **Known limits:** nominations, claims, reports, media and batches are filtered after each queue's cap (50 latest
    decisions, 200 waiting images, 100 batches): skipped on purpose, fine at current volume. The stale queue is filtered
    in the database before its 500-record limit. A batch whose drafts were all deleted by a rollback has no country and
    shows only under "All countries".
  - **For the owner:** name the reviewers and languages per country; approve the new copy (nomination country field and
    error, import `country` messages, the evidence guidance's words).
  - **Checks:** `pnpm check` exit 0 (unit 639); `pnpm test:db` exit 0; `pnpm test:integration` 553 passed, 9 skipped,
    `claim-documents` failed (ClamAV unhealthy, known); `pnpm build` and `pnpm budget` exit 0; e2e imports, add-shop,
    admin-countries, admin-report, claims, admin at 1440 and 390: 32 passed, 10 skipped (run-once tests); publishing
    (imports, claim decisions, nomination) 3 passed.
- **2026-11-30, review round** (two-axis review of a755b3b2, no blocker). Filter chips with the selected state of
  COMPONENT-STATES §2 (ink fill, paper label, tick) instead of buttons (`tests/unit/country-filter-chips.test.tsx`);
  migration 0056: `lookup_places` finds a named country's places by the start of their names (was the global top 20
  filtered afterwards), and the UTC+3 date; claim, nomination and report pages lead back to the filter, also after a
  decision (`lib/country-filter.ts` `keepCountry`); BE sole traders, personal identification numbers and the KVK cost
  beside its citation in CLAIM-EVIDENCE; e2e shows media and batches of another country hidden and a signed-in account
  without a role getting the 404.

