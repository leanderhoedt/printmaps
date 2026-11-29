# 77: Netherlands and Luxembourg coverage

**Priority:** P2 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** wontfix
**Superseded by:** `.scratch/geo-expansion/` (D-084, ADR-0012), tickets 05 (Wave 1: Benelux), with the groundwork 01–04, 06, 08 and 12. Retired 2026-11-29; the text below is kept as it was.
**Blocked by:** 68 (Launch readiness (Gate C))
**Sources:** spec §0.3 · docs/04 location launch plan · FR-054 (NL/LU places without schema change)
**Why P2:** Expansion follows the Belgian pilot by spec.

**What to build:** The atlas expands beyond the Belgian pilot with licensed places and listings.

**Demo:** Defined at triage.

## Boundaries
- **In:** To be scoped when triaged.
- **Out:** Everything else.

## Acceptance criteria
- [ ] Provisional: NL or LU places come from a licensed gazetteer and coverage polygons, with no schema change (FR-054).
- [ ] Final scope, criteria and verification are confirmed at triage.

## Verification
- Defined at triage.

## Definition of done
- [ ] Triaged with the owner: scope, criteria, verification and priority confirmed; then re-prioritised to P0 or P1 and set to `ready-for-agent`.

## Comments

- **Retired 2026-11-29 (Claude, owner D-084 §17: "Retire old Ticket 77 as superseded, preserving its history and replacement references").** ADR-0012 replaces its premise ("no schema change"): Benelux is now Wave 1 of `.scratch/geo-expansion/spec.md`. The Netherlands and Luxembourg are loaded and validated in `.scratch/geo-expansion/issues/05-wave-1-benelux.md`, on the country rules (01), place lookup (02), disambiguation (03), the gazetteer loader (04), phones (06), moderation by country (08) and addresses and units (12). Status `wontfix` is the triage vocabulary's closed state (`docs/agents/triage-labels.md`); nothing here was built.
