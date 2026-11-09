# 74: Dutch and French interface

**Priority:** P2 · **Milestone:** E · Launch readiness · **Size:** L
**Status:** needs-triage
**Blocked by:** 65 (Accessibility, privacy, performance audit)
**Sources:** spec §0.4 · D-005 · spec §9 non-goals · FR-004 (accessible form status in every language)
**Why P2:** English at launch; the message catalogue (04) keeps the interface ready.

**What to build:** The interface is available in Dutch and French with reviewed translations.

**Demo:** Defined at triage.

## Boundaries
- **In:** To be scoped when triaged.
- **Out:** Everything else.

## Acceptance criteria
- [ ] Provisional: Dutch and French come from reviewed translations of the message catalogue (04); no machine-translated page claims review (spec §0.4).
- [ ] Final scope, criteria and verification are confirmed at triage.

## Verification
- Defined at triage.

## Definition of done
- [ ] Triaged with the owner: scope, criteria, verification and priority confirmed; then re-prioritised to P0 or P1 and set to `ready-for-agent`.

## Comments
- **Hand-off from the catalogue split (Claude, 2026-11-09, lane `messages-split`):** the catalogue is one file per namespace in `messages/en/`. Server code reads it through `lib/messages.ts`; the 18 modules a client bundle reaches import their own namespace files directly (`@/messages/en/<namespace>.json`), so their bundles carry only their own strings (`tests/unit/client-copy.test.ts`). Adding Dutch and French means choosing the language in those 18 places too: one seam for the client side (for example the strings passed from a Server Component, or a per-locale module chosen at build time) is part of this ticket.
