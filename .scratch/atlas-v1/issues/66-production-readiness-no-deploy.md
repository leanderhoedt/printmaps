# 66: Production readiness without deploying

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 02 (Offline setup, CI and quality gates), 64 (Security verification)
**Sources:** FR-050, FR-047 · docs/06 (CI matrix, monitoring and incident response, launch sequence steps 3–5) · docs/03 config and environment · docs/05 go-live sign-offs 3–4 · IMPLEMENTATION-PATH §3 (provider blockers)

**What to build:** Everything needed to deploy safely is prepared and verified locally, and nothing is deployed until the owner approves.

**Demo:** Run a production build with a missing variable; read the runbook and the restore-drill record.

## Boundaries
- **In:** Environment validation at build and start (required variables, `DEMO_MODE` false, service key server-only, `CONTACT_EMAIL`, `NEXT_PUBLIC_MAP_STYLE_URL`); documented hosted Supabase and Vercel setup (EU region pending); a monitoring and error-reporting adapter with PII redaction (route errors, auth errors, database latency, tile errors, failed emails); `docs/operations/RUNBOOK.md` (severity levels, first responder, rollback, backup restore drill, data deletion); configured rate limits; a staging plan with synthetic data only; the deployment checklist.
- **Out:** Production deployment and purchasing services (owner approval).

## Owner blockers
- Production only: hosting region (DP-28), SMTP provider (DP-29), tile provider (DP-16), Supabase and Vercel projects, domain (D-001), git remote. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [ ] A production build fails for each missing or invalid required variable (tests).
- [ ] Runbook and checklist exist; a backup restore drill is rehearsed locally and recorded.
- [ ] The monitoring adapter redacts personal data (test).
- [ ] No deployment happens.

## Verification
- Build-guard tests; drill record in STATUS.
- Standard gates (spec.md §6): `pnpm check`; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 17 (Claude, 2026-10-31):** the checklist confirms that every feature `/about` and `/methodology` describe exists before launch: suggesting a shop, claims, search and ranking, the evidence labels, and the correction, report and removal forms. Otherwise the pages are edited first. Only the forms are marked "being built" today.
