# 51: Owner capability edits with truthful evidence labels

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 48 (Owner dashboard)
**Sources:** FR-026 (capability edits), FR-029, FR-015 · spec §8 scenario 6 · docs/05 (downgrade when evidence is withdrawn) · D-016

**What to build:** Owners update what they make and whether it is in-house; approved changes show as "Owner reported", and only an editor's documented check shows "Editor checked".

**Demo:** As an owner, mark a capability in-house; approve it as an editor and read "Owner reported"; add an editor check.

## Boundaries
- **In:** Owners propose processes, products and finishing with provision; editor approval sets `owner_declared` with a date; an editor evidence check sets `editor_verified` with an evidence record and date; withdrawn evidence downgrades the label; "Capabilities reviewed: {n} of {m} · {date}" recomputes; revisions and audit events.
- **Out:** Auto-publishing (76).

## Acceptance criteria
- [x] Scenario 6 end to end: claim approved → owner updates a capability → after approval the label reads "Owner reported · {date}", never "Editor checked".
- [x] An editor check with evidence sets "Editor checked · {date}" and updates the review count.
- [x] An owner can never set the evidence level directly (S4 test).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-10, lane `t51-owner-capabilities`):** migration 0031 (`capability_keeper`). An owner says, per active process, product and finishing, in-house, outsourced, not sure or not offered (`propose_capabilities`); what differs from the listing waits as one proposal, replaced by a newer one with a new id. An editor approves it (each change as `owner_declared`, "Owner reported", dated when the owner sent it, with a revision and the last owner update) or rejects it; a proposal whose author no longer manages the listing leaves the queue and answers `stale`. Only `check_capability` makes `editor_verified` ("Editor checked"), with a public evidence link and the provision the editor saw; withdrawing it restores the row exactly (level, date, source), both as revisions; an owner's approved change ends a check, and a check follows its row through a merge. The owner never names an evidence level, and independent (imported) evidence keeps its source until an approved owner change replaces it, as a revision records. "Capabilities reviewed: {n} of {m}" counts the checks (ticket 09's signal). The personal-data export includes capability updates. UI: **What you make** on the owner dashboard; **Capabilities** and **Owner updates waiting** on the admin pages.
  - Evidence: `tests/integration/capability-updates.test.ts` (12), `tests/integration/privacy-export.test.ts`, `db/tests/public_access.test.sql`, `tests/e2e/capability-updates-publishing.spec.ts` (scenario 6's update, approval and check on the profile; the claim step is tickets 33 and 39's), `tests/e2e/dashboard.spec.ts`.
  - Limits: only active terms can be proposed; a term becomes active when its definition is approved (D-035). An `editor_verified` row written outside `check_capability` (none in the app; the fixtures' checks now have records) answers `unrecorded` on withdrawal. When an ownership ends or moves, a trigger rejects the owner's pending updates for that listing, with the reason.
  - Review: two axes, twice. Round 2: the round-1 findings resolved, no critical or high; its medium fixed (an ended ownership left the update pending, to come back if the account owned the listing again: now rejected by a trigger) and its lows (a double send, the conflict message, a withdrawal offered for every checked capability, fixture checks with records, "dated when sent" wording). Round 1: one high fixed (an ex-owner's pending update could be approved); mediums fixed (a replaced update kept its id, a check did not name the provision seen, checks stayed behind on a merged duplicate, the personal-data export missed the updates) and lows (the sent date, lock order, the proposal's own listing for cache tags, accessible names per capability, shared refusal code, revisions for checks, the help text naming products).
- **Wave regression (Claude, 2026-11-10, main `8d0e115`):** the full e2e suite (every width 360/390/768/1280/1440 in light and dark, axe and overflow, WebKit and Firefox journeys, the publishing project) 1200 passed, 0 failed, 833 skipped (once-per-run and journey-only guards); `pnpm check`, integration, pgTAP, budget, `auth:verify` (local), secret scan and dependency audit as in STATUS. The ADR-0006 criterion is checked on that run.
