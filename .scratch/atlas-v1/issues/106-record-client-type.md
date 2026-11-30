# 106: Owners and imports record a shop's client type, with its evidence

**Priority:** P1 · **Milestone:** D · Shop participation · **Size:** M
**Status:** needs-triage
**Blocked by:** 62
**Why P1:** ticket 62's "Serves the trade (as reported)" filter shows only while a published listing reports the client type `trade`, and nothing in the app can record one yet, so production never offers it. FR-007 makes the trade filter optional ("optionally"), so this is not a launch MUST.
**Sources:** FR-007 · spec §3 (client type) · owner ruling 2026-11-29 (D-084 §13, `docs/review/OWNER-ADR-0012-APPROVAL-2026-11-29.md`) · ticket 62 · COPY §5, §6

**What to build:** A shop's client type (today only `trade`) can be recorded the ways a capability is, each with its evidence label and date, and never inferred:
- Owners report it on the dashboard: a yes-or-no choice, separate from "What you make", with no provision. It reaches `propose_capabilities` (or a sibling function) and waits for an editor's review like any owner update. Approved, it is "Owner reported" with the date the owner sent it.
- CSV imports carry it in their own column. The row shows "Imported from {source}", with the source required, and the editor approves it with the rest of the import.
- Editors review it on the listing's admin page: approve or reject an owner's report, and check it against evidence ("Editor checked"), or withdraw that check. No provision is shown anywhere.

It is never inferred from commercial printing, a product, a process or a website's wording (D-084 §13). It implies no trade-only eligibility, wholesale pricing, confidential white-label fulfilment or in-house production.

**Demo:** As U-OWNER1, report "Serves the trade" for D01. As U-EDITOR, approve it. D01's profile lists it as "Owner reported · {date}", and Explore's "Serves the trade (as reported)" switch finds D01. Import a CSV row with the client type: after approval, the profile shows "Imported from {source}".

## Boundaries
- **In:** the owner's report and its review, the import column, the editor's check and withdrawal, audit events, the evidence log entry, and the copy for each (COPY §6 labels).
- **Out:** other client types (`consumer`, `business`), which need their own approved definitions (D-035); inference of any kind; ranking (a client type never orders results, FR-011).

## Acceptance criteria
- [ ] An owner can report or withdraw the client type. It is published only after an editor approves it, as "Owner reported" with the date sent, and it never carries a provision.
- [ ] An import row can carry it, with its source. An unknown value is a row problem, and an approved row publishes it as "Imported from {source}".
- [ ] An editor can check it against recorded evidence and withdraw that check. Each change writes an audit event.
- [ ] No path infers it, and no screen (owner, admin, public) shows a provision for it or counts it as a capability.
- [ ] The trade switch appears on Explore once a listing reports `trade` (ticket 62's live check), and goes as soon as the last such listing is suppressed.
- [ ] Meets ADR-0006 "Ticket requirements". Migrations are reversible or carry a documented rollback, and new grants have pgTAP allowlist entries.

## Verification
- Integration tests for the owner proposal and its review (`tests/integration/capability-updates.test.ts`), the import column (`import-preview`, `import-apply`) and the editor's check; pgTAP for any grant.
- e2e: the demo path above, with axe at every width in light and dark.
- Standard gates (spec.md §6).

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Opened (Claude, 2026-11-30, from ticket 62's review):** today `propose_capabilities` (migration 0031) takes process, product and finishing only, and imports take facet terms only (`app/admin/imports/actions.ts`), so a client type can be recorded only by a direct database row. Ticket 62 already keeps client types out of every capability list, count and in-house rule, shows their evidence without a provision (profile, evidence log, staff review), and reads the switch's availability live.
