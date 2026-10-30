# 26: Nominate a shop

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 04 (Site chrome), 05 (Place gazetteer)
**Sources:** FR-020 (AM-17), FR-023 (confirmation, consent), FR-013 (write validation), FR-022 (rate limits; duplicates in 37) · D-024 · COPY §5a · docs/05 abuse threat model

**What to build:** Anyone suggests a missing print shop without an account; nothing becomes public until an editor approves it.

**Demo:** Open /add-shop, submit with and without a website, then submit too often to see the cooldown.

## Boundaries
- **In:** `/add-shop` (name, city through the gazetteer, website optional, identification details required without a website, optional context, optional notification consent unchecked by default); the COPY §5a notice; server validation (zod, URL scheme and host); an abuse fingerprint (salted HMAC kept 24 hours) rate limit and honeypot, no hostile CAPTCHA; confirmation screen; private submission storage; the "Add a shop" navigation link.
- **Out:** Editor review (32), duplicate signals (37), entry points on explore and landing (36), the analytics event (44).

## Acceptance criteria
- [ ] A nomination without a website but with identifying details is accepted; one with neither is rejected with error text linked to the field.
- [ ] `javascript:` and other non-http(s) URLs are rejected; output is always escaped.
- [ ] The rate limit shows a human-readable cooldown and reveals no internal signal.
- [ ] Nothing appears publicly and submitter data is never public.
- [ ] The confirmation screen shows; consent is stored separately and unchecked by default.
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [ ] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests (validation, rate limit); e2e form with axe; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
