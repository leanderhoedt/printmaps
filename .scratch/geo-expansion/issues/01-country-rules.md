# 01: Country rules decide postal checks, border checks and publication

**Wave:** 0 · International foundation · **Size:** M
**Status:** done (landed on lane `geo-01-country-rules`; see docs/review/LANE-LOG.md)
**Blocked by:** none. Coordinate with 02 (Workstream A, D-084 §16): both add migrations and touch place queries; agree
the migration numbers and the order before either starts.
**Sources:** ADR-0012 §2, §4, §5, §6 · D-084 §2, §4, §6 · spec §0.3, FR-003, FR-054.3 (v1.4) · ADR-0008 (allowlist) ·
docs/GAZETTEER.md "Coverage boundary", "Shop write validation"

**What to build:** One table, `countries`, holds each country's rules: its postal rule (`place`, `review`, `format`,
`none`), calling code and trunk prefix, distance unit, address format, and its **publication authorization**:
`closed` (default) or `public` on production; `test` only on local, CI or a named non-production database. The shop
trigger checks postal codes by the rule and points by the country's polygon, with
a review warning instead of a silent pass inside the tolerance. Publishing and restoring check the authorization.
Geographic readiness and directory coverage stay derived (ADR-0012 §2), so nothing else is stored.

**Demo:** On a freshly migrated local database: publishing a Ghent draft is refused (BE is `closed`); the operator sets
BE to `test` (allowed: the target is local) and a demo listing publishes while a genuine one is refused; at `public` the
genuine one publishes, the demo one is refused, and no other draft changes; the same command aimed at a hosted URL
refuses `test`; a fixture country with rule `none` refuses a postal code; one with `review`
accepts an unconfirmed code with a warning; a point 0.6 km over the BE border (Wattrelos) is accepted with a review
warning, one 6 km out (Roosendaal) is refused.

## Boundaries
- **In:** the `countries` migration (RLS on; `atlas_public` and every role whose writes run `check_shop_place` read it;
  only `atlas_operator` changes `publication`; no app role writes it; `places.country` and `coverage_areas.country`
  reference `countries`, so a country's row exists before its places and polygon: each country's wave ticket (05, 11 and
  on) creates it, and ticket 04's loader and ticket 02's benchmark only load into countries that have one); rows for BE, NL and LU with today's postal
  behaviour and `publication = 'closed'`; `check_shop_place` reading the rule; one function that forms and the import
  preview call for warnings (postal association, border tolerance), shown to the editor at the decision; the publish and
  restore checks in 0009's `listing_publisher` functions; an audited operator command to set a country's publication in
  one database, refusing `test` unless the target is local (`isLocal`, `lib/demo-mode.ts`) or the caller names a
  non-production host with `--test-on <host>` (the `seedTarget` pattern of `scripts/db.ts`); the seeds setting
  `test`: `pnpm db:reset` on the local database, and `pnpm db:seed --fixtures-on <host>` on the non-production host it
  names; `pnpm data:guard` failing for a `test` value and for any demo shop or any shop (draft or published) on a
  staging-test or fixture place, everywhere but a local database and the one host named with `--test-on <host>`, where
  both are expected (production is never named, so there both always fail); the runbook:
  on production `public` is set per country after the owner's go, the hosted site shows no listings until real,
  rights-compliant listings are published, and hosted checks use the staging-test places and terms (no shops) while
  publishing paths are tested locally and in CI; STAGING-CONFIG §7 updated (no hosted test shops through the staff
  flows); the tolerance review written into docs/GAZETTEER.md.
- **Out:** other countries' rows (04, then each wave); phones (06); units and address lines (12); place lookup (02).

## Acceptance criteria
- [x] No migration sets `publication`; a freshly migrated database publishes nothing until an operator sets it (test).
- [x] `closed`, `test` and `public` behave as in the demo for demo listings, listings on staging-test or fixture places,
      and genuine listings (`tests/integration/listings.test.ts`).
- [x] Changing `publication` publishes no draft and writes an audit event; lowering it while the country has published
      listings is refused.
- [x] BE `9000`, NL `3011ab` (stored `3011 AB`) and LU `1009` are accepted and refused exactly as today;
      `tests/integration/gazetteer.test.ts` passes unchanged.
- [x] `review`: a valid format the gazetteer does not confirm is accepted and the editor sees a warning (import preview,
      correction review, and the listing's page where it is published); `format` checks the format only; `none` refuses
      any code, naming the country; a clearly invalid format is refused under every rule. *(Nomination approval shows
      no warning: a nomination carries neither a postal code nor a point, so there is nothing to check there; the
      draft it creates gets either only through a correction or an import, which show it.)*
- [x] A point outside its country's polygon but within the tolerance is accepted only with a review warning (shown in
      the import preview and again on the listing's page where an editor publishes it; a publication despite it is
      recorded as `listing.published_with_warnings`); beyond it, refused; swapped coordinates are detected as today.
- [x] Public counts, the landing, the API and the sitemap still count published listings only (regression tests).
- [x] The operator command refuses `test` for a non-local target without `--test-on` naming that host, and refuses
      `--test-on` for any other host (unit tests, as `seedTarget`'s).
- [x] `pnpm data:guard` fails for a `test` value, and for a demo shop or any shop on a staging-test or fixture place,
      anywhere but a local database and the one host named with `--test-on <host>`, where both are expected; production
      is never named, so there both always fail (tests).
- [x] pgTAP: the allowlist and the role checks above.
- [x] Rollback note, dry-run in a rolled-back transaction.

## Verification
- `pnpm test:integration` (gazetteer, listings, imports, nominations, reports), `pnpm test:db`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or
  high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and
      LANE-LOG are updated, and the status is `done`.

## Comments

- **2026-11-29:** rewritten for D-084 (three notions of ADR-0012 §2, `review` postal rule, border review, operator-set
  publication); `ready-for-agent` by the owner's §5. Corrected the same day: synthetic shops never exist in the
  production database (owner §2), so `test` is for non-production databases only and the hosted "BE to `test`" step is
  gone.
- **2026-11-30 (Claude, lane `geo-01-country-rules`, not landed; `/code-review` not run yet):** implemented test-first.
  - **Schema:** `db/migrations/0049_country_rules.sql` (after 0048 of the `serves-the-trade-filter` lane). `countries`
    (enums `postal_check`, `publication`, `distance_unit`), rows BE, NL, LU with today's postal behaviour and no
    publication value (every row starts `closed`; a trigger refuses inserting another); `places.country` and
    `coverage_areas.country` reference it. `shop_place_check(place, postal_code, location)` is the one function the
    shop trigger, the import preview (`import_check`, which gains `postal_problem` and `warnings`) and the correction
    review (`correction_warnings`, staff only) read; `check_shop_place` keeps every BE/NL/LU message. The publish and
    restore gate wraps 0042's `change_listing_status` (renamed `_0042`); outcome `publication`, audited as
    `listing.publication_held`. A publication change takes the privacy gate's advisory lock, so it and a publication
    are decided one after the other. Rollback: `docs/review/evidence/geo-01-country-rules/rollback.sql`, dry-run on a
    local scratch database inside `begin … rollback` (countries gone, 0042's function back with its owner and grant,
    0034's import_check back, an NL code stored `3011 AB` by 0001's trigger again; the database unchanged afterwards).
  - **Operator command:** `pnpm countries list|publication <code> <closed|test|public> [--test-on <host>]`
    (`scripts/countries.ts`, atlas_operator, `ROLES_ACTOR` as actor). `pnpm db:reset` sets BE, NL and LU to `test`
    (local only). `pnpm data:guard` gains `--test-on <host>`.
  - **Evidence per criterion:** no migration sets publication and a fresh database is all `closed`
    (`tests/integration/country-rules.test.ts` "publication after migrations alone", which migrates a scratch database;
    `tests/unit/country-publication.test.ts` scans every migration). `closed`/`test`/`public` for demo, fixture-place,
    staging-test-place and genuine listings, a change publishing no draft, its audit event and date, lowering refused
    while listings are published, restores checked, and the projection, the API's `search_shops` and the sitemap
    listing exactly the published ones (`tests/integration/listings.test.ts` "publication authorization by country").
    BE/NL/LU unchanged (`tests/integration/gazetteer.test.ts`, unchanged, passes; LU `1009`/`L-1009` in
    country-rules). `review`, `format`, `none` and the editor's warnings in the import preview and the correction
    review (country-rules, fixture countries XR, XF, XN). A nomination carries no postal code and no point, so it has
    no warning to show. Border: Wattrelos accepted with `near_border` in the import preview, Roosendaal refused,
    swapped detected (gazetteer, country-rules). Operator target checks (unit test). Data guard: `test` outside local
    and the named host, any shop on synthetic data in a hosted database (unit test; queries in country-rules).
    pgTAP: `db/tests/public_access.test.sql` allowlists, `db/tests/countries.test.sql` (RLS, only the operator updates
    `publication` and nothing else, no other role writes, created closed, change dated and audited).
  - **Measured:** `shop_place_check` over 5,000 rows with points near Ghent: 264 ms locally (the app's statement limit
    is 2 s).
  - **Docs:** `docs/GAZETTEER.md` (country rules; border tolerance review: 2 km kept, now never silent),
    `docs/operations/RUNBOOK.md` "Country publication", `docs/operations/STAGING-CONFIG.md` §7 (no hosted test shops),
    `docs/ROLES.md`, `GLOSSARY.md` (country rules, readiness, publication authorization, coverage, synthetic listing),
    `docs/review/TEST-SEAMS.md` S10.
  - **Checks (2026-11-30):** `pnpm check` exit 0 (unit 505); `pnpm test:integration` on a scratch copy of the local
    stack: 46 of 48 files pass; `claim-documents` needs the ClamAV container, which is unhealthy locally (not this
    change), and `discovery`'s statement-timeout test failed once under the parallel e2e load and passes alone (52/52);
    `pnpm test:db` exit 0 (9 files, 81 tests); `pnpm data:guard` exit 0 (local demo), and with `DEMO_MODE=false` exit 1
    on the local demo data only, as before; `pnpm test:e2e` (the publishing, imports, report, nomination, removal and
    admin specs and what they pulled in): 1,712 passed, 4 failed, all outside this change (see the lane report).
  - **Before landing:** two-axis `/code-review`; STATUS and LANE-LOG (D-021). On a hosted database, `pnpm data:guard`
    now fails for any shop on the staging-test places (STAGING-CONFIG §7 used to enter some through the staff flows):
    they are removed or the branch reset before the guard passes.
- **2026-11-30 (Claude, review fixes on the same lane):** the two-axis review found no critical spec gap; its points are
  fixed in 0049 itself (not landed, on no hosted database; the shared local database was rolled back with the first
  version's rollback and migrated again).
  - **Audit writer:** the change's audit event is written by an invoker trigger (`countries_publication_audit`), so
    `db_role` is the operator's role, not the definer's (pgTAP `countries.test.sql`; listings test).
  - **Gate order:** the authorization is a trigger on the write that would publish (`shops_authorized_publication`,
    before `shops_catalogue_number`); `change_listing_status` answers `publication` only then. A stale `seen` answers
    `conflict`, an impossible change `invalid`, a closed listing's restore in a closed country `done` (it returns to
    closed), and a refused publication takes no catalogue number (listings test "answers publication only …").
  - **Race:** two connections, a publication in flight and a lowering, then the reverse: one waits and the other's
    result is consistent (listings test "decided one after the other").
  - **Border and postal review on the draft:** `listing_warnings` (staff) recomputes the warnings from the listing's
    stored values; the listing page shows them where it is published and restored, the correction review shows the
    proposed code's, and a publication despite a warning is recorded as `listing.published_with_warnings`
    (country-rules "the listing keeps its border warning"). It replaces `correction_warnings`.
  - **Regression:** on a freshly migrated database a Ghent draft's publication answers `publication` (country-rules);
    the landing total, the place pages' counts, the API's search and the sitemap follow published listings only at
    each step of the publication flow (listings test).
  - **`test` on a named host:** `pnpm data:guard --test-on <host>` expects both the `test` countries and the synthetic
    shops there; anywhere else (production is never named) both fail. `pnpm db:seed --fixtures-on <host>` sets that
    host's countries to `test` before the fixtures, as `pnpm db:reset` does locally (all countries, none named).
  - **One definition of synthetic:** `synthetic_source(uuid)` in SQL, read by `publication_allows` and the guard's
    query, tied to the TypeScript ids by a test; `Publication` comes from `ENUMS.publication`, `Outcome` from `PASSED`.
  - **Postal problems:** `format` and `association` are told apart under every rule (the shop write keeps 0001's words
    for BE, NL and LU); one table maps them to the preview's messages, and the preview names countries from
    `countries.name_en`. The migration scan also catches unqualified updates and upserts of `publication`.
  - **Docs:** ticket text (nomination approval, the foreign keys), ADR-0012 §5 (the foreign keys), ticket 04 (measure
    the tolerance on US–CA, US–MX and Alaska borders at load), GAZETTEER, RUNBOOK.
  - **Checks after the fixes (2026-11-30):** `pnpm check` exit 0 (60 files, 506 unit tests); `pnpm test:db` exit 0 (9
    files, 81 tests); `pnpm test:integration` on a fresh scratch copy: 47 of 48 files, 458 passed, 9 skipped, only
    `claim-documents` failing (ClamAV unhealthy locally); `pnpm test:e2e` with the publishing, imports, report,
    nomination, removal and admin specs (the publishing project pulls in the rest): 1,711 passed, 5 failed, 1,420
    skipped, 5 did not run; of the 5, rerun alone, only WebKit's skip-link focus (`chrome.spec.ts:54`) fails, unrelated.
    Rollback dry-run repeated with the new objects.
- **2026-11-30 (Claude, re-review fixes):** the re-review passed on both axes. Small fixes: country rows come from the
  wave tickets (ticket 04 criterion; this ticket's In line), the named `--test-on` host as the one exception in the
  guard criterion, a landing regression that publishes a Belgian demo draft, ADR-0008 lists `countries`, warnings in the
  admin's `band` notice, `PlaceWarning` from `Warning`, an unknown postal refusal fails loudly, and the defensive code
  the foreign keys make dead is gone. `pnpm check` exit 0 (506 unit tests); `pnpm test:db` exit 0 (81 tests);
  country-rules, listings, import-preview and gazetteer 52/52; e2e admin, imports, report and admin-report 68 passed,
  36 skipped; the publishing specs (publishing, imports-publishing, report-publishing) pass, report-publishing on its
  second run (the first compared the profile while the map was still loading).
