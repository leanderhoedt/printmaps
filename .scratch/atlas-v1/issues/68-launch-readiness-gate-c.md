# 68: Launch readiness: licensed data and Gate C sign-offs (human)

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** L
**Status:** ready-for-human
**Blocked by:** 65 (Accessibility, privacy, performance audit), 66 (Production readiness), 67 (Real-device validation), 87 (Remove Supabase), 88 (Neon project and cutover), 89 (Place search scope), 90 (Results first on Explore), 91 (Show more pagination), 92 (Remove one personal detail), 93 (Owner-update date), 94 (Owner-confirmed date), 95 (Import duplicates within a file), 98 (Claim evidence PDF safety), 99 (R2 storage adapter), 102 (Profile stale after a second change), 103 (Landscape panel layout shift), 104 (Tile failure count)
**Sources:** FR-049, FR-050 · spec §10 Gate C · docs/06 launch sequence · docs/05 go-live sign-offs · D-001, D-004, D-008, D-009, D-010, DP-16, DP-28, DP-29

**What to build:** The real atlas is ready for the owner's launch decision: licensed data loaded and checked, legal texts and providers in place, no demo data anywhere.

**Demo:** Walk through the Gate C checklist with its evidence links.

## Boundaries
- **In:** The licensed starter dataset imported through 52 and 57 into staging; one person checks 20+ representative profiles; zero `is_demo` rows in production data; accurate coverage copy for the pilot region; privacy and terms reviewed by counsel; providers configured; the docs/05 go-live sign-offs recorded; launch approval requested from the owner.
- **Out:** The deployment itself and any social posting (owner only).

## Owner blockers
- Production only: D-001 name and domain, D-004 pilot region, D-008 PREPTA URL and assets, D-009 licensed data, D-010 legal and controller, DP-16 tiles, DP-28 hosting region, DP-29 SMTP. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] Every Gate C item is checked with evidence.
- [ ] The owner's explicit launch approval is recorded before any deployment.

## Verification
- Human checklist with evidence links.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked by the person who did the work, with evidence under `## Comments`.
- [ ] Claude records the result in STATUS and LANE-LOG in a new lane; nothing is reported as passed that was not performed. Status `done`.

## Comments
