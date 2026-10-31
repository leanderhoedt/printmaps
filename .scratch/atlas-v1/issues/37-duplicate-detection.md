# 37: Duplicate detection

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 32 (Nomination review)
**Sources:** FR-022, FR-020 (published-only hint), FR-049 · TEST-SEAMS S2 (N-DUP, D21, D22)

**What to build:** Likely duplicates are caught before they reach the atlas: submitters see a gentle hint about an existing published listing, and editors see every candidate with its reasons.

**Demo:** Nominate "Demo Print House 01 BV" and see the hint; open the editor queue to see the candidates.

## Boundaries
- **In:** Signals: canonical URL or domain, normalised name, proximity (≤ 150 m when coordinates exist; the same postal code when only a city is given, TEST-SEAMS S2) and country; the public hint "This might already be listed: {shop}. Is it the same business?" names published listings only; the editor queue shows candidates with reasons; reusable by the importer (52).
- **Out:** Automatic merging (always a human decision; merge in 31).

## Acceptance criteria
- [ ] N-DUP dedupes against D01; D21 is flagged by proximity; D22 (NL, same name) is not a duplicate.
- [ ] The hint never names a pending or suppressed listing (test with D15).
- [ ] Editors see candidates and reasons.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- S2 integration tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 06 (Claude, 2026-10-31):** D22 has D01's exact name ("Demo Print House 01") and differs only by country (NL, Rotterdam), so the country signal is what keeps it from being a duplicate.
- **Hand-off from ticket 26 (Claude, 2026-10-31):** nominations already hint on the same name in the same place and on the same website host (published listings only), and link an identical pending suggestion through `submissions.possible_duplicate_of`. Add the reasons (`website_domain`, `normalized_name`, `proximity`, country) on top of that link. Before anything fetches a nominated website (canonical URL), resolve the host and refuse private, loopback and link-local addresses at connect time: the form only blocks IP literals and single-label names (docs/05 "SSRF via website URL").
- **Update from ticket 26 (Claude, 2026-10-31):** `submissions.hinted_shop_id` holds the published listing a visitor was shown and said is different. Shared hosts (facebook.com, instagram.com …) give no website hint today.
