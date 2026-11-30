# 08: Moderation by country

**Wave:** 1 · Benelux (needed before any country is authorized) · **Size:** M
**Status:** needs-triage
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
- [ ] Each admin queue and the admin report filter by country; staff-only, 404 for others as today.
- [ ] The import preview resolves "Bergen" with `country = NL` and flags it without one (`tests/e2e/imports.spec.ts`).
- [ ] A nomination's place resolves within a country (geo-expansion ticket 03 review): the form takes the country (a
      choice, defaulting to none), so a Benelux nomination with a bare postal code (`1000`) stays one place once a
      country sharing it (BG, SI, MK, CH) loads; without a country, a shared code lists its places labelled with their
      country, as today (tests with a fixture country sharing `1000`).
- [ ] A date entered as today at 00:30 in Athens is accepted (test with a fixed clock).
- [ ] BE, NL and LU have evidence guidance; the claim page shows the right section.
- [ ] The review-capacity record exists, with an empty row meaning "not ready", and the authorization runbook (01) cites
      it as a precondition for `public`.

## Verification
- `pnpm test:integration` (imports, admin report); `pnpm test:e2e` (admin queues, imports, claims), axe on the admin
  pages.
- Standard gates (`.scratch/atlas-v1/spec.md` §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] atlas-v1 spec §6 definition of done met.

## Comments

- **2026-11-29:** placed in Wave 1 and updated for D-084 §9 (review capacity before activation, no invented editors).
