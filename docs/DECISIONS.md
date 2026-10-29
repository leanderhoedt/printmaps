# Decisions Register

The initial baseline is a proposal. Record actual human approval and nontrivial divergences as dated ADRs. Do **not** mark a proposed decision approved without confirmation.

| ID | Decision | Baseline | Status | Owner/next action |
|---|---|---|---|---|
| D-001 | Public name | Print Shop Atlas (working name) | Pending | Check domain/trademark and approve |
| D-002 | Brand concept | A: Printed Atlas vs B: Workshop Index | Pending | Human chooses after review of visual proofs |
| D-003 | PREPTA disclosure | Explicit, subordinate maker credit; neutral search | Proposed policy | Confirm legal/public copy |
| D-004 | Launch region | Belgium pilot, extensible to Benelux | Proposed | Approve sourced starting region |
| D-005 | UI language | English first, NL/FR ready | Proposed | Confirm user priority |
| D-006 | DB/auth/storage | Supabase PostgreSQL/PostGIS/Auth/Storage | Proposed | Technical ADR during planning |
| D-007 | Map tech | MapLibre + compliant hosted tiles | Proposed | Choose tile provider and legal terms |
| D-008 | PREPTA URL/assets | Supplied by owner, never guessed | Blocked | Provide verified URL and approved logo/assets |
| D-009 | Initial real dataset | Licensed, manually moderated | Blocked | Provenance/license and source approval |
| D-010 | Data controller and legal | Identify and review before public launch | Blocked | Controller + privacy counsel |
| D-011 | Issue tracking | Matt Pocock local Markdown tracker | Planned | `/setup-matt-pocock-skills` config |
| D-012 | Shop profile claims | Manual editor approval | Proposed policy | Confirm support workload |

ADR template for decisions: `docs/adr/NNNN-short-name.md` with Context, Decision, Alternatives, Consequences, Requirements affected, Approval/date, Revisit trigger.
