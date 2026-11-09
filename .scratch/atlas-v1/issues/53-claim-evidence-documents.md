# 53: Private claim evidence documents

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 33 (Request a claim)
**Sources:** FR-025 (supporting evidence), FR-051 (claim evidence deleted 90 days after the decision) · COPY §8 (private upload note) · docs/05 (private evidence leakage) · docs/03 media

**What to build:** Claimants add a private document as evidence; only editors can see it, and it is deleted 90 days after the decision.

**Demo:** Attach a document to a claim; try to open its URL signed out (denied); open it as an editor.

## Boundaries
- **In:** An optional document upload in the claim evidence step (type checked by bytes, size limits); a private bucket with short-lived signed URLs for editors only; guest, owner and stranger access denied; decision dates recorded for the retention job.
- **Out:** Running the purge (61).

## Acceptance criteria
- [ ] A decided claim's documents and their stored files are gone 90 days after the decision, and kept at 90 days − 1 s (S9, ticket 61's purge extended).
- [ ] Guests and other users cannot fetch the file (S4/S5 test); editors reach it only through a signed URL.
- [ ] Upload validation matches 50 (type by bytes, size).
- [ ] The decision date is recorded for the 90-day purge.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S5 integration tests; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 61 (Claude, 2026-11-09):** FR-051 "claim evidence: 90 days after decision" and S9 "+91d after a decision deletes claim evidence objects": the purge clears `claims.notes` today; this ticket's stored documents must go with them. Extend `public.retention_purge` (migration 0023) and `lib/retention.ts` to delete the documents and their stored objects 90 days after the decision, with the period − 1 s / + 1 s test, and add the class to `docs/operations/RETENTION.md`. Acceptance criterion: "A decided claim's documents and their stored files are gone 90 days after the decision, and kept at 90 days − 1 s (S9)."
