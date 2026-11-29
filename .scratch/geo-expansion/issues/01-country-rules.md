# 01: Country rules decide postal checks, border checks and publication

**Wave:** 0 · International foundation · **Size:** M
**Status:** ready-for-agent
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
- [ ] No migration sets `publication`; a freshly migrated database publishes nothing until an operator sets it (test).
- [ ] `closed`, `test` and `public` behave as in the demo for demo listings, listings on staging-test or fixture places,
      and genuine listings (`tests/integration/listings.test.ts`).
- [ ] Changing `publication` publishes no draft and writes an audit event; lowering it while the country has published
      listings is refused.
- [ ] BE `9000`, NL `3011ab` (stored `3011 AB`) and LU `1009` are accepted and refused exactly as today;
      `tests/integration/gazetteer.test.ts` passes unchanged.
- [ ] `review`: a valid format the gazetteer does not confirm is accepted and the editor sees a warning (import preview,
      nomination approval, correction review); `format` checks the format only; `none` refuses any code, naming the
      country; a clearly invalid format is refused under every rule.
- [ ] A point outside its country's polygon but within the tolerance is accepted only with a review warning; beyond it,
      refused; swapped coordinates are detected as today.
- [ ] Public counts, the landing, the API and the sitemap still count published listings only (regression tests).
- [ ] The operator command refuses `test` for a non-local target without `--test-on` naming that host, and refuses
      `--test-on` for any other host (unit tests, as `seedTarget`'s).
- [ ] `pnpm data:guard` fails for a `test` value outside local and the named host, and for a demo shop or any shop on a
      staging-test or fixture place in a hosted database (tests).
- [ ] pgTAP: the allowlist and the role checks above.
- [ ] Rollback note, dry-run in a rolled-back transaction.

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
