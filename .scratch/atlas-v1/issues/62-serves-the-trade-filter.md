# 62: "Serves the trade" filter

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** needs-info
**Blocked by:** 13 (Capability filters)
**Sources:** FR-007 ("optionally trade-only") · COPY §5 (filter group "Serves the trade (as reported)") · spec §3 (client type) · SPEC-AUDIT A-18 · docs/brand/system/components.html (trade switch)

**What to build:** Trade buyers limit results to shops that report serving the trade, as the approved filter design shows.

**Demo:** On /explore turn on "Serves the trade (as reported)" and reload.

## Boundaries
- **In:** A trade facet from the reported client type, labelled "(as reported)"; URL round-trip; accurate counts.
- **Out:** Language facets (71).

## Acceptance criteria
- [ ] The filter uses the reported client type and its label says "as reported".
- [ ] URL round-trip and counts are tested (S1).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 13 (Claude, 2026-11-07):** `facetOptionsOf` (`lib/discovery/facets.ts`) leaves client-type terms out; add the facet there, to `FACETS`/the link and `API_PARAMS`, and to `listing_matches` (migration 0010) with its own AND clause.
- **Blocked (Claude, 2026-11-14):** the filter needs a `client_type` term ("Serves the trade"), and the taxonomy has none; a new term is public only when it is active and approved (D-035), and the owner asked on 2026-11-13 not to activate unapproved definitions. The proposed term and definition are row §6 of `docs/review/TAXONOMY-DECISIONS-2026-11-14.md`. Once approved: the term in `content/taxonomy/`, a `trade` search parameter (search_shops and /api/shops), the "Serves the trade (as reported)" switch beside In-house only, URL round-trip and count tests (S1).
