# 62: "Serves the trade" filter

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** in-progress
**Blocked by:** 13 (Capability filters)
**Sources:** FR-007 (the optional "Serves the trade (as reported)" filter, D-084; before 2026-11-29 "optionally trade-only") · owner ruling 2026-11-29 (`docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md` §13) · COPY §5 (filter group "Serves the trade (as reported)") · spec §3 (client type) · SPEC-AUDIT A-18 · docs/brand/system/components.html (trade switch)

**What to build:** Trade buyers limit results to shops that report serving the trade, as the approved filter design shows.

**Demo:** On /explore turn on "Serves the trade (as reported)" and reload.

## Boundaries
- **In:** A trade facet from the reported client type, labelled "(as reported)"; URL round-trip; accurate counts.
- **Out:** Language facets (71).

## Acceptance criteria
- [x] The filter uses the reported client type and its label says "as reported".
- [x] URL round-trip and counts are tested (S1).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S1 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 13 (Claude, 2026-11-07):** `facetOptionsOf` (`lib/discovery/facets.ts`) leaves client-type terms out; add the facet there, to `FACETS`/the link and `API_PARAMS`, and to `listing_matches` (migration 0010) with its own AND clause.
- **Blocked (Claude, 2026-11-14):** the filter needs a `client_type` term ("Serves the trade"), and the taxonomy has none; a new term is public only when it is active and approved (D-035), and the owner asked on 2026-11-13 not to activate unapproved definitions. The proposed term and definition are row §6 of `docs/review/TAXONOMY-DECISIONS-2026-11-14.md`. Once approved: the term in `content/taxonomy/`, a `trade` search parameter (search_shops and /api/shops), the "Serves the trade (as reported)" switch beside In-house only, URL round-trip and count tests (S1).
- **Unblocked (owner, 2026-11-29, `docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md` §13):** `trade` approved as a customer-type attribute, "The business explicitly accepts production work from other print businesses, resellers or print-industry intermediaries." Not trade-only; an audience, not a print-production capability; never inferred from commercial printing; it implies no trade-only eligibility, wholesale pricing, confidential white-label fulfilment or in-house production. Checked against this ticket: the spec's "trade-only" (FR-007) and the prototype's disabled "Trade only (no data yet)" switch (`docs/brand/system/components.html`) contradict the ruling, so the switch reads "Serves the trade (as reported)" (COPY §5) with a help line that says "Not necessarily trade only", and has no disabled no-data state: it shows only while a published listing reports the client type (TAXONOMY-DECISIONS-2026-11-14 §6).
- **Implemented (Claude, 2026-11-29, lane `serves-the-trade-filter`, not landed).** Evidence per criterion:
  - Term: `content/taxonomy/client-types.yaml` (`trade`, kind `client_type`, the owner's definition verbatim, active, `approved: { by: owner, date: 2026-11-29 }`, no aliases); `scripts/content-sync.ts` reads the file; `tests/integration/taxonomy-sync.test.ts` "syncs the client types" (outside demo mode too).
  - Reported client type, "as reported": `listing_matches` keeps shops with a `shop_capabilities` row of an active `client_type` term (migration `0048_trade_filter.sql`); the existing record (owner reported, imported or editor checked, with its date) is the source. Fixtures: D09 owner reported, D03 imported (`db/seed.sql`, TEST-SEAMS §2). The switch's label and help: `messages/en/explore.json`, COPY §5.
  - Never a capability: in-house only, with no capability chosen, no longer counts client-type rows; the trade clause never reads a provision; cards leave client types out (`lib/discovery/search.ts`); the profile record keeps `clientTypes` apart from `capabilities` (`lib/shops/profile.ts`), so previews, share images, social cards, JSON-LD and the review signal cannot show or count it; the staff capability review shows its evidence without a provision. Tests: `tests/integration/discovery.test.ts` "Serves the trade (ticket 62)" (order, AND with facets and in-house, a client-type row marked in-house never counts, inactive term, scope counts, city-level notes, the switch offered only while reported, `searchShops` cards), `tests/integration/og.test.ts` "a shop's client type".
  - URL round-trip and counts (S1): `trade=1` in `parseQuery`/`serializeQuery`/`searchFor` and `/api/shops` (`tests/unit/discovery-query.test.ts`: round trip, dropped when not offered or not 1, API 400s); `tests/e2e/filters.spec.ts` "Serves the trade (as reported)" (switch, link, count equals cards, no card shows it, reload, pill removal; phones through the sheet's live count) and the no-JavaScript GET form; the accessibility test now runs with the switch on at every width in light and dark.
  - ADR-0006: the existing shadcn `switch`, through one `FilterSwitch` for In-house only and the trade switch (`components/discovery/filter-fields.tsx`), brand tokens only; no new shadcn component.
  - Migration 0048 documents its rollback; pgTAP allowlists updated (`ranking_reader` reads `taxonomy_terms.kind`; the three search signatures).
  - Checks (2026-11-29, local stack): `pnpm check` exit 0 (unit 59 files, 497 tests); `pnpm test:db` exit 0 (8 files, 74 tests); `pnpm test:integration` exit 1: 46 of 47 files, 438 tests passed, `claim-documents.test.ts` stopped because the local ClamAV container is unhealthy (not restarted: a restart downloads signatures); `pnpm test:e2e` (the whole suite, by accident) 1710 passed, 6 failed: the two in `capabilities.spec.ts` predate this lane (they expect `digital` as a draft; the owner approved it in bbedd198), the switch first pushed Apply under an open group at 1440 (three `filters.spec.ts` failures, fixed: both switches share one slot), and one `unified-search.spec.ts` timing failure; rerun of `filters`, `unified-search`, `admin` and `api` specs after the fix: 91 passed, 0 failed, exit 0.
  - Not done here, for the owner: recording a client type. Owners cannot report it (`propose_capabilities` takes process, product and finishing only) and imports cannot either (`app/admin/imports/actions.ts` takes facet terms), so until one of those paths exists only a database row records it and production shows no switch. `filter_applied` has no `trade` dimension (would need a migration of the `activity_counts` check and docs/04). Two-axis `/code-review` not run on this lane yet.
- **Review fixes (Claude, 2026-11-30, same lane):**
  - Terminology (D-084 §13): PRODUCT-SPEC FR-007 and the trade-printer persona row now name "Serves the trade (as reported)", not trade-only. `docs/brand/system/components.html` shows the shipped label, with no disabled state. TAXONOMY-DECISIONS-2026-11-14 §6 and TAXONOMY-OWNER-APPROVAL-2026-11-15 row 9 carry a dated "superseded" note; their history is kept.
  - Recording a client type is ticket 106 (needs-triage, blocked by 62). spec.md's generated tables are refreshed with `docs/review/tools/check-tickets.py --write`.
  - The profile's "Sources & freshness" log lists client types again (`evidenceLog` reads `clientTypes` too). Tests: `tests/unit/profile-signals.test.ts`, and D09 in `tests/integration/og.test.ts`.
  - The switch's availability is read live, outside `"use cache"` (ADR-0007 amendment of 2026-11-19, D-078). The listing tags may not be carried by a cached read (`tests/unit/runtime-cache.test.ts`), so the cached part holds only the taxonomy, and `getFacetOptions` adds an uncached check of whether a published listing reports `trade`. Suppressing the last such shops withdraws the switch at once (`tests/integration/discovery.test.ts`). The new guard in `tests/unit/runtime-cache.test.ts` fails when any `"use cache"` function reads the published listings.
  - One shared rule: `isClientType` and `CLIENT_TYPE` in `lib/discovery/query.ts` serve the cards, the facets, the profile and the staff review. SQL keeps its own literal in `listing_matches` (migration 0048): the database cannot import the app's constant, and passing it as a bind parameter would only hide the same rule.
  - The staff review builds the evidence line from a message template (`admin.listings.evidenceLine`).
- **Re-review fixes (Claude, 2026-11-30, same lane):**
  - D-084 wording in spec.md §9 note 2 and in this ticket's Sources line. SPEC-AUDIT A-18 carries a dated "superseded" note: any evidence label counts.
  - `getFacetOptions` is wrapped in React's `cache`, so one request makes one live trade check and a page agrees with its metadata. It has one error wrap.
  - `trade` is always a boolean (`false` by default).
  - The cards exclude client types in SQL (`CLIENT_TYPE` as a bind parameter).
  - `CLIENT_TYPE`, `TRADE` and `isClientType` live in `lib/client-types.ts`, so `lib/shops` no longer imports `lib/discovery`.
