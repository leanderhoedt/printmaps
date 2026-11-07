# 13: Capability filters with in-house semantics and accurate counts

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** L
**Status:** done
**Blocked by:** 08 (Explore list)
**Sources:** FR-007 (AM-01), FR-011 (filters are not ranking inputs) · spec §3 (Offset group) · COPY §5 (filter groups, AND/OR hint, in-house help) · COMPONENT-STATES §2 · TEST-SEAMS S1, J2

**What to build:** Visitors combine process, product, finishing and region filters, optionally limited to in-house work, and always see an accurate count.

**Demo:** On /explore select Offset, then In-house only; open the phone filter sheet at 390 px; reload the URL.

## Boundaries
- **In:** Multi-select per facet (OR within a facet, AND across facets); "Offset" selects sheetfed and web; region values from the gazetteer; in-house only per AM-01 (excludes outsourced and unknown; with no capability selected a shop needs at least one in-house capability); applied pills with remove and Clear all; the AND/OR hint; native form controls (GET without JavaScript); a Filters button with the applied count and a filter sheet on phones (Apply/Reset); shadcn checkbox and switch added through the pinned CLI and restyled; evidence level is never a filter.
- **Out:** "Serves the trade" filter (62), specialty chips from search (19).

## Acceptance criteria
- [x] S1: in-house on offset excludes D03; in-house excludes D10, which appears without it; Digital OR Offset returns both sets; Process AND Finishing requires both.
- [x] Counts equal the number of returned items for every tested combination.
- [x] Filters work with JavaScript off (GET) and on (no full reload).
- [x] The phone filter sheet reports the applied count, offers Apply and Reset, and returns focus.
- [x] Every filter round-trips through the URL.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; e2e J2 (in-house + reload); keyboard; axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 06 (Claude, 2026-10-31):** 8 of the 13 fixture terms are inactive until the owner approves their definitions (D-035), so facet tests on them need activated terms (or explicit test activation, as `tests/integration/taxonomy-sync.test.ts` does).
- **Owner ruling, 2026-10-31 (D-035):** a group such as "Cutting & finishing" filters with OR over its member terms. A result shows only the terms the shop reported; never show the group, or a sibling term, as the shop's capability.
- **Hand-off from ticket 15 (Claude, 2026-11-07):** `/api/shops` answers 400 for any parameter it does not know, so `process`, `product`, `finishing` and `provision` are "unsupported" until this ticket adds them to `API_PARAMS` and `API_HELP` in `lib/discovery/query.ts` (`parseApiQuery`) and to `Search`; an unknown facet value must stay a 400 there (TEST-SEAMS S1). The Explore link already carries `sort`, `pageSize` and `cursor`: a filter change starts at the first page (leave `cursor` out of the filter form).
- **Implementation note (Claude, 2026-11-07):** the ticket asks for both a GET form without JavaScript and shadcn controls. Both hold through progressive enhancement: shadcn `toggle` chips and `switch` once the page runs; native checkboxes styled from the same tokens before that (docs/02 "Tailwind and shadcn/ui integration", rule 9). Not built, recorded for a later pass: a per-value count on chips and the disabled "No shops yet" chip (COMPONENT-STATES §2 "Count shown when known"); Esc and outside-click closing for the desktop disclosures (one opens at a time).
- **Done (Claude, 2026-11-07, lane `t13-filters`).** Evidence per criterion:
  - S1: `tests/integration/discovery.test.ts` "Filters" (scenario 1 with D10 after the exact shops; in-house on offset excludes D03; with no capability selected every result has an in-house capability and D10 and D03 drop out; Process AND Finishing; inactive terms filter nothing in; regions; scope counts under filters; filters never reorder), mutation-checked against the in-house rule; `tests/e2e/api.spec.ts` (a group, a member named on its own, OR within and AND across; unknown and inactive values are a 400).
  - Counts equal returned items: `tests/e2e/filters.spec.ts` "counts equal the cards" (six combinations and each widened scope), and J2 on wide screens and phones.
  - Without JavaScript (GET) and with it (no full reload): `filters.spec.ts` "the filter form is a GET form" and J2's page marker.
  - The phone sheet: applied count on the trigger, Reset, live count, Show, focus back on the trigger after Esc, and a sheet closed without Show reopening on the link's filters (`filters.spec.ts`).
  - Round trip through the URL: `tests/unit/discovery-query.test.ts` (canonical order, member ids, S1's malformed link), J2's reload and Back, J4 with a member id on Explore.
  - ADR-0006: shadcn `toggle` (chip variant and size) and `switch` (pinned CLI, restyled) once the page runs, native checkboxes before (docs/02 rule 9); `sheet`; both new controls on `/design-system`; axe and overflow with the controls open at every width in light and dark; the keyboard path with a 3px focus ring.
  - Migration 0010 has a documented rollback; pgTAP: role allowlists, and `ranking_reader` reads capabilities of published shops only.

