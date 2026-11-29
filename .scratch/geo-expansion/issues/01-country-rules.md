# 01: Country rules decide a shop's postal code and publication

**Wave:** 0 · Groundwork · **Size:** M
**Status:** needs-triage
**Blocked by:** ADR-0012 approval (owner)
**Sources:** ADR-0012 §2, §4, §5 · FR-054.3 · spec §0.3 · docs/GAZETTEER.md "Shop write validation" · ADR-0008 (public allowlist)

**What to build:** Each country's rules live in one table, `countries`: its postal-code rule, calling code, trunk prefix,
distance unit, address format and the date it was covered. A shop's postal code is checked by its country's rule
instead of the hard-coded NL case, and a listing is published only in a covered country. BE, NL and LU behave exactly
as today.

**Demo:** On a local database, add a labelled test country whose rule is `none`, save a shop there with a postal code
(refused, naming the country), then publish a draft in a country that is not covered (refused) and one in Belgium
(published).

## Boundaries
- **In:** the `countries` migration (RLS on, read by `atlas_public` and by every role whose writes run
  `check_shop_place`, as 0012 and 0016 granted `coverage_areas`; no write grant to app roles); rows for BE, NL and LU,
  with `covered_on` set for BE only; `check_shop_place` reading `postal_check`, `postal_pattern`, `postal_key` and
  `postal_display`; `places_postal_codes_format` relaxed to a generic shape; publish and restore (0009's
  `listing_publisher` functions) refusing a country without `covered_on`; the pgTAP allowlist.
- **Out:** loading other countries (04, 05); phones (06); miles and address lines (12); place lookup (02).

## Acceptance criteria
- [ ] BE `9000`, NL `3011ab` (stored `3011 AB`) and LU `1009` are accepted and refused exactly as today:
      `tests/integration/gazetteer.test.ts` passes unchanged.
- [ ] A `format` rule accepts any well-formed code and ignores the place's codes; a `none` rule refuses any postal code
      with a message naming the country.
- [ ] Publishing or restoring a listing whose country has no `covered_on` is refused with a clear message; BE listings
      publish as before (`tests/integration/listings.test.ts`).
- [ ] `atlas_public` can read `countries` and nothing more than before (pgTAP allowlist); no app role can write it.
- [ ] The migration carries a rollback note, dry-run in a rolled-back transaction.

## Verification
- `pnpm test:integration` (gazetteer, listings, imports), `pnpm test:db`.
- Standard gates (`.scratch/atlas-v1/spec.md` §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or
  high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and
      LANE-LOG are updated, and the status is `done`.

## Comments
