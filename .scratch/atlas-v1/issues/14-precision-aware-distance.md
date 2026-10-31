# 14: Precision-aware distance for city-level listings (D-028)

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 08 (Explore list), 82 (Server data access on pg)
**Sources:** FR-011 (D-028), FR-014 (precision) · ADR-0005 · docs/review/tools/expected-distance.py · TEST-SEAMS S1 (D10, D14) · COPY §5 (approximate distance) · D-028 clarifications 2–4

**What to build:** City-level shops rank fairly by their expected distance over the municipality and are always labelled approximate; their hidden points never leave the server.

**Demo:** Search Ghent and read the approximate distance on the Demo Quick Print 10 card.

## Boundaries
- **In:** Ranking distance R·f(d/R) with R = √(land area/π) for city and hidden listings, from the place reference point; exact listings unchanged; displayed distance equals ranking distance; "≈ X km · approximate (city-level location)" on cards; city-level markers at the reference point; hidden listings get no marker; no stored point for city or hidden listings in any public payload.
- **Out:** The viewport-inclusion rule (20), a radius control in the UI (71).

## Acceptance criteria
- [ ] Unit test: f(0) = 2/3, f(1) = 32/(9π), and the asymptote match `expected-distance.py` within tolerance.
- [ ] S1: D10 and D14 rank by expected distance; D10 never gets distance 0; ties between city-level fixtures resolve by name, then id.
- [ ] No public payload (HTML, API, JSON-LD) contains D14's stored point (a test scans responses).
- [ ] Labels read exactly as COPY §5.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- Unit and S1 integration tests.
- E2E: a city-level card shows the approximate distance label.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Note from ticket 08 (Claude, 2026-10-31):** `ranking_distance_m` and `expected_distance_factor` (migration `20261031210000`) already implement R·f(d/R) with the oracle table, pgTAP checks f(0), f(1), f(3) and the interpolation, and the Explore cards show "≈ X km · approximate (city-level location)". Left here: city-level markers at the reference point, no marker for hidden listings, and the scan that no public payload contains D14's stored point.
- **Neon migration (D-044, 2026-10-31):** the remaining work is database ranking and query code, which the migration lane owns until ticket 82 lands; start after it, on the new data access.
