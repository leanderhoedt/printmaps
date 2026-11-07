# 31: Renames, merges and archived listings (308/410)

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 25 (Publish, suppress, restore)
**Sources:** FR-019 (308/410 matrix), FR-035 (merge) · TEST-SEAMS S6 (D16, D20) · docs/03 (`shop_slugs`)

**What to build:** Old and duplicate addresses keep working safely: renamed and merged shops redirect to the right profile, closed shops say they are no longer listed without revealing a name, and nothing hidden can be enumerated.

**Demo:** Open /shops/demo-merged-20 (308 to D01) and /shops/demo-archived-16 (410).

## Boundaries
- **In:** Slug history with 308 to the current slug, only towards published listings; merging a duplicate gives a 308 to the canonical listing and keeps history; archived listings answer 410 with a generic page that shows no name; a historical slug of a suppressed or archived listing answers with that listing's own status; privacy erasure answers 404, never 410; admin merge and archive actions with audit events.
- **Out:** Sitemap (30) already excludes these listings.

## Acceptance criteria
- [ ] D20 redirects 308 to D01; a renamed fixture redirects 308; D16 answers 410 without its name; a suppressed listing's old slug answers exactly like an unknown slug.
- [ ] Redirect targets are published listings only (test).
- [ ] All of these stay out of sitemap, search, link previews and API.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S6 integration tests; admin e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** status changes go through `change_listing_status` (migration 0009), which allows only draft/pending → published, published → suppressed and suppressed → published; archiving adds its transition there, with its audit action, and `staff_listings` leaves archived listings out today.
