# 51: Owner capability edits with truthful evidence labels

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 48 (Owner dashboard)
**Sources:** FR-026 (capability edits), FR-029, FR-015 · spec §8 scenario 6 · docs/05 (downgrade when evidence is withdrawn) · D-016

**What to build:** Owners update what they make and whether it is in-house; approved changes show as "Owner reported", and only an editor's documented check shows "Editor checked".

**Demo:** As an owner, mark a capability in-house; approve it as an editor and read "Owner reported"; add an editor check.

## Boundaries
- **In:** Owners propose processes, products and finishing with provision; editor approval sets `owner_declared` with a date; an editor evidence check sets `editor_verified` with an evidence record and date; withdrawn evidence downgrades the label; "Capabilities reviewed: {n} of {m} · {date}" recomputes; revisions and audit events.
- **Out:** Auto-publishing (76).

## Acceptance criteria
- [ ] Scenario 6 end to end: claim approved → owner updates a capability → after approval the label reads "Owner reported · {date}", never "Editor checked".
- [ ] An editor check with evidence sets "Editor checked · {date}" and updates the review count.
- [ ] An owner can never set the evidence level directly (S4 test).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S3 integration tests; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
