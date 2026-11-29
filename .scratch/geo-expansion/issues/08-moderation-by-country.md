# 08: Moderation by country

**Wave:** 2 · Europe (needed by every wave after 1) · **Size:** M
**Status:** needs-triage
**Blocked by:** 01 (Country rules), 03 (Same-named places)
**Sources:** ADR-0012 §8 · FR-022 (moderation, duplicates by country) · FR-036 (imports) · claims (tickets 33, 39, 53) ·
the admin report and stale queue (ticket 58)

**What to build:** Editors can work one country at a time: nominations, claims, reports, listings, imports and the stale
queue filter by country with counts. An import can name each row's country. Each covered country has written guidance
on the evidence that proves a link to a business there, shown to editors on its claims.

**Demo:** With labelled fixtures in BE and NL: filter the nominations queue to the Netherlands; import a CSV with a
`country` column where "Bergen" resolves to the Dutch place; open an NL claim and read the NL evidence guidance.

## Boundaries
- **In:** a country filter (URL state, counts) on every admin queue and the admin report; an optional `country` import
  column (ISO code or English name), resolving the place within it, and flagging an ambiguous name without it;
  `app/admin/imports/actions.ts:92-94` no longer judging "today" in Brussels alone (a date that is today in any covered
  country is accepted); `docs/operations/CLAIM-EVIDENCE.md` with a section per covered country, linked from the claim page
  for that country.
- **Out:** the guidance for countries not yet in a wave (written in that wave's ticket).

## Owner blockers
- Which editors read which languages (ADR-0012 §8); a country opens only with its editors.

## Acceptance criteria
- [ ] Each admin queue and the admin report filter by country; staff-only, 404 for others as today.
- [ ] The import preview resolves "Bergen" with `country = NL` and flags it without a country (`tests/e2e/imports.spec.ts`).
- [ ] A date entered as today at 00:30 in Athens is accepted (test with a fixed clock).
- [ ] BE and NL have evidence guidance; the claim page shows the right section.

## Verification
- `pnpm test:integration` (imports, admin report); `pnpm test:e2e` (admin queues, imports, claims), axe on the admin
  pages.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments
