# 01: Country rules decide postal checks, border checks and publication

**Wave:** 0 · International foundation · **Size:** M
**Status:** in-progress (lane `geo-01-country-rules`, not landed)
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
  only `atlas_operator` changes `publication`; no app role writes it); rows for BE, NL and LU with today's postal
  behaviour and `publication = 'closed'`; `check_shop_place` reading the rule; one function that forms and the import
  preview call for warnings (postal association, border tolerance), shown to the editor at the decision; the publish and
  restore checks in 0009's `listing_publisher` functions; an audited operator command to set a country's publication in
  one database, refusing `test` unless the target is local (`isLocal`, `lib/demo-mode.ts`) or the caller names a
  non-production host with `--test-on <host>` (the `seedTarget` pattern of `scripts/db.ts`); the local seed setting
  `test` on local databases only; `pnpm data:guard` failing for a `test` value outside local and the named host, and for
  any demo shop or any shop (draft or published) on a staging-test or fixture place in a hosted database; the runbook:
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
      nomination approval, correction review); `format` checks the format only; `none` refuses any code, naming the
      country; a clearly invalid format is refused under every rule.
- [x] A point outside its country's polygon but within the tolerance is accepted only with a review warning; beyond it,
      refused; swapped coordinates are detected as today.
- [x] Public counts, the landing, the API and the sitemap still count published listings only (regression tests).
- [x] The operator command refuses `test` for a non-local target without `--test-on` naming that host, and refuses
      `--test-on` for any other host (unit tests, as `seedTarget`'s).
- [x] `pnpm data:guard` fails for a `test` value outside local and the named host, and for a demo shop or any shop on a
      staging-test or fixture place in a hosted database (tests).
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
