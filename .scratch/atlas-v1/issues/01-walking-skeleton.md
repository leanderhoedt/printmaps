# 01: Walking skeleton: a demo shop profile served from the database

**Priority:** P0 · **Milestone:** A · Technical foundation · **Size:** L
**Status:** ready-for-agent
**Blocked by:** None (can start immediately)
**Sources:** FR-013 (render), FR-014 (SSR core), FR-015 · ADR-0006 · docs/03-ARCHITECTURE.md (schema, decision points: data access, caching) · TEST-SEAMS S6 (part), ground rules · IMPLEMENTATION-PATH SL0

**What to build:** From a clean checkout a developer starts the local Supabase stack, applies migrations, seeds one labelled demo shop and opens /shops/demo-print-house-01. The page is server-rendered from the database: name, place, capability rows with provision and evidence labels (spec §6 wording), "Not provided" for gaps and a safe website link. This tracer bullet through database → service → Server Component → test is what every later ticket extends.

**Demo:** `pnpm db:start && pnpm db:reset && pnpm db:env && pnpm dev`, then open http://localhost:3000/shops/demo-print-house-01.

## Boundaries
- **In:** Local Supabase stack with the CLI pinned as an exact dev dependency; first migrations for the tables this page needs (places, sources, taxonomy, shops, shop capabilities), shaped so later tickets extend them (future branch locations, NL/LU places); a typed data-access module; ADR-0007 recording the data-access approach and the Next.js caching settings (`cacheComponents`, `partialPrefetching`); a `pnpm test:integration` runner.
- **Out:** Full fixture set (06), taxonomy sync (03), gazetteer (05), full profile design (09), auth (07).

## Acceptance criteria
- [ ] `pnpm db:reset` (or the documented equivalent) builds an empty local database, applies migrations and seeds the demo shop; the README developer section documents it.
- [ ] `/shops/demo-print-house-01` returns 200 with server-rendered HTML: name, "Ghent", every capability with its provision label (In-house / Outsourced / Not confirmed) and evidence label (for example "Editor checked · 03 Sep 2026").
- [ ] Missing fields read "Not provided"; nothing is inferred.
- [ ] The website renders as a link only for a validated http(s) URL, with `rel="noopener noreferrer"` and an accessible name that includes the shop; any other value is never a link.
- [ ] An unknown slug returns 404.
- [ ] The service-role key never reaches client bundles (a test scans the build output).
- [ ] ADR-0007 is written and linked from docs/03.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.

## Verification
- `pnpm test:integration` asserts the profile HTML against the seeded database (S6 part).
- Unit tests for label and date formatting (`03 Sep 2026`).
- E2E smoke of the profile at 390 and 1440 with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
