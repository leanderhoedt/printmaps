# 01: Walking skeleton: a demo shop profile served from the database

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** done
**Blocked by:** None (can start immediately)
**Sources:** FR-013 (render), FR-014 (SSR core), FR-015 · ADR-0006 · docs/03-ARCHITECTURE.md (schema, decision points: data access, caching) · TEST-SEAMS S6 (part), ground rules · IMPLEMENTATION-PATH SL0

**What to build:** From a clean checkout a developer starts the local Supabase stack, applies migrations, seeds one labelled demo shop and opens /shops/demo-print-house-01. The page is server-rendered from the database: name, place, capability rows with provision and evidence labels (spec §6 wording), "Not provided" for gaps and a safe website link. This tracer bullet through database → service → Server Component → test is what every later ticket extends.

**Demo:** `pnpm db:start && pnpm db:reset && pnpm db:env && pnpm dev`, then open http://localhost:3000/shops/demo-print-house-01.

## Boundaries
- **In:** Local Supabase stack with the CLI pinned as an exact dev dependency; first migrations for the tables this page needs (places, sources, taxonomy, shops, shop capabilities), shaped so later tickets extend them (future branch locations, NL/LU places); a typed data-access module; ADR-0007 recording the data-access approach and the Next.js caching settings (`cacheComponents`, `partialPrefetching`); a `pnpm test:integration` runner.
- **Out:** Full fixture set (06), taxonomy sync (03), gazetteer (05), full profile design (09), auth (07).

## Acceptance criteria
- [x] `pnpm db:reset` (or the documented equivalent) builds an empty local database, applies migrations and seeds the demo shop; the README developer section documents it.
- [x] `/shops/demo-print-house-01` returns 200 with server-rendered HTML: name, "Ghent", every capability with its provision label (In-house / Outsourced / Not confirmed) and evidence label (for example "Editor checked · 03 Sep 2026").
- [x] Missing fields read "Not provided"; nothing is inferred.
- [x] The website renders as a link only for a validated http(s) URL, with `rel="noopener noreferrer"` and an accessible name that includes the shop; any other value is never a link.
- [x] An unknown slug returns 404.
- [x] The service-role key never reaches client bundles (a test scans the build output).
- [x] ADR-0007 is written and linked from docs/03.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- `pnpm test:integration` asserts the profile HTML against the seeded database (S6 part).
- Unit tests for label and date formatting (`03 Sep 2026`).
- E2E smoke of the profile at 390 and 1440 with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

**2026-10-30, Claude (lane `t01-walking-skeleton`).** Built test-first at the TEST-SEAMS seams: S4 part, S6 part, unit tests, S7.
- **Evidence:**
  - `tests/unit/capability-labels.test.ts` and `tests/unit/external-link.test.ts` (`pnpm test`).
  - `tests/integration/public-read-boundary.test.ts` (S4 part, `pnpm test:integration`). Anon is denied on the base `shops` table and reads `public_shops`, whose columns equal the allowlist exactly. It also sees capabilities of published shops only and cannot write.
  - `tests/e2e/shop-profile.spec.ts`, S6 HTTP: 200 with all five D01 capabilities and their labels; the same 404 for unknown and unpublished slugs; the service-role key, loaded from `.env.local`, absent from `.next/static`.
  - Same file, S7: every row's labels; the safe website link reached by keyboard with a visible focus ring of at least 2px, and at least 44px tall on phones; axe with zero violations and no overflow at all five widths in light and dark; the 404 page accessible.
  - Screenshots: `docs/review/evidence/01-walking-skeleton/`.
- **Results (Node 24.14.1):** `pnpm check` exit 0 (40 unit); `pnpm test:integration` exit 0 (4); `pnpm test:e2e` exit 0 (123). Full history in LANE-LOG.
- **Deviations and decisions:**
  - Missing data follows COPY §7: "Not provided" (description, and a profile with no capabilities), "Website not listed", and "Not public" for email and phone.
  - The S6 HTTP checks run in Playwright against the production server it builds; `pnpm test:integration` covers the database seam (S4). Recorded in ADR-0007.
  - The 404 needed `proxy.ts`. With Cache Components the profile builds as a partial prerender, so `notFound()` in the page returned 200 (the S6 test caught it). Proxy fails closed with 503 when the lookup fails, and no request header can skip the check (ADR-0007 §4, regression-tested).
  - Public reads use the published projections `public_shops` and `public_shop_capabilities` from this ticket on, as TEST-SEAMS S4 requires. Ticket 06 extends them.
  - Branded 404 page (approved copy from `gone.html`) and error page (COPY §13). The 404 search form and Explore link arrive with /explore (ticket 08).
- **Review:** two-axis `/code-review`; findings and resolutions are in LANE-LOG.

- **Follow-up, 2026-10-31 (owner-requested ADR-0007 security review, lane `adr-0007-security-review`):**
  - No exploitable issue was found. Eight latent weaknesses were fixed, for example write privileges on the views, grant-all default privileges, and a status check that could hang.
  - The projections now run as the least-privilege role `projection_reader` (D-034).
  - Public reads time out after 2 s; Proxy covers sub-paths and its 503 is `no-store`.
  - Report: `docs/review/ADR-0007-SECURITY-REVIEW.md`. The status stays `done`.
