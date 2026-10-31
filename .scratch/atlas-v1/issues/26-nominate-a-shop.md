# 26: Nominate a shop

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 04 (Site chrome), 05 (Place gazetteer)
**Sources:** FR-020 (AM-17), FR-023 (confirmation, consent), FR-013 (write validation), FR-022 (rate limits; duplicates in 37) · D-024 · COPY §5a · docs/05 abuse threat model

**What to build:** Anyone suggests a missing print shop without an account; nothing becomes public until an editor approves it.

**Demo:** Open /add-shop, submit with and without a website, then submit too often to see the cooldown.

## Boundaries
- **In:** `/add-shop` (name, city through the gazetteer, website optional, identification details required without a website, optional context, optional notification consent unchecked by default); the COPY §5a notice; server validation (zod, URL scheme and host); an abuse fingerprint (salted HMAC kept 24 hours) rate limit and honeypot, no hostile CAPTCHA; confirmation screen; private submission storage; the "Add a shop" navigation link.
- **Out:** Editor review (32), duplicate signals (37), entry points on explore and landing (36), the analytics event (44).

## Acceptance criteria
- [x] A nomination without a website but with identifying details is accepted; one with neither is rejected with error text linked to the field.
- [x] `javascript:` and other non-http(s) URLs are rejected; output is always escaped.
- [x] The rate limit shows a human-readable cooldown and reveals no internal signal.
- [x] Nothing appears publicly and submitter data is never public.
- [x] The confirmation screen shows; consent is stored separately and unchecked by default.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.
- [x] Migrations are reversible or carry a documented rollback; new tables have RLS; `pnpm test:integration` covers the seam.
- [x] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- S2 integration tests (validation, rate limit); e2e form with axe; security tests.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:integration`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane `t26-nominate-a-shop` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion** (D-040):
  - **Website optional:** a nomination without a website but with identifying details is accepted; one with neither is rejected, with the error linked to the field (`aria-invalid`, `aria-describedby`, and a focused summary with links). Tests: `tests/integration/nominations.test.ts`; e2e `tests/e2e/add-shop.spec.ts`.
  - **Website safety:** `javascript:`, `ftp:`, addresses with credentials, IP literals in any notation (`127.0.0.1`, `0x7f.1`, `2130706433`, `[::1]`, `169.254.169.254`), single-label hosts and local or internal names (`.localhost`, `.local`, `.internal`, …) are rejected in `lib/nominations.ts` (zod) and again by the table check. React escapes all output, and the shop name in the thank-you is plain text. Tested. A name that resolves to a private address is a fetch-time check: hand-off to ticket 37.
  - **Rate limit:** 5 nominations an hour per client, keyed by an HMAC fingerprint of the IP (`ABUSE_HMAC_SECRET`; rows older than an hour are deleted on the next request, the scheduled purge is ticket 61). The acknowledgement mail has its own limit, 5 an hour per mailbox (+tags count as one) from any client, and carries nothing the visitor typed. The page shows a human-readable cooldown ("Try again in 42 minutes") and nothing about the signal. Tested (integration and e2e).
  - **Nothing public:** `submissions`, `consents` and `nomination_requests` are unreadable and unwritable for every public role (integration test). No profile exists for a nomination (e2e: 404). Submitter details live only in `consents`.
  - **Confirmation and consent:** the thank-you screen shows; the consent is unchecked by default and stored as a separate `consents` row only when ticked; the acknowledgement mail uses the D-037 nomination template and is best effort (the page never claims a mail was sent). Tested.
  - **Duplicates (owner, 2026-10-31):**
    - An exact name in the same place against published listings shows the COPY §5a hint with a link. Sending then needs "It's a different shop. Send it".
    - Unpublished listings are never named (tested with D15 and D17).
    - The same website host as a published listing, anywhere, shows the same hint (not shared hosts such as facebook.com).
    - The hint is checked before the rate limit (public data, read with the anon client), so it costs no attempt. A deliberate send stores the named listing in `hinted_shop_id` for the editor; a changed name or website that matches another listing shows the hint again.
    - An identical pending suggestion is stored and linked to the first (`possible_duplicate_of`), never merged: an editor decides (ticket 32).
    - Fuzzy signals and reasons (proximity, country, similar names) stay with ticket 37.
  - **Spam:** a honeypot field (`leave_blank`, a name autofill doesn't target) hidden from people and assistive technology. A bot that fills it sees the normal thank-you, and nothing is stored. No CAPTCHA, as the ticket asks.
  - **ADR-0006:**
    - shadcn Textarea and Checkbox added with the pinned CLI, restyled to the brand field box and atlas.css `.check`, and shown on `/design-system`;
    - a shared `AlertBanner` (also used by sign-in), sage notice band, brand tokens only;
    - a Server Component page with one client form;
    - axe clean at every width and theme; the header gains "Add a shop".
  - **Migration:** `20261031190000_nominations.sql`, rollback documented, RLS on every new table.
  - **Inputs:** every field validated on the server with length limits, the city resolved through the gazetteer (ambiguous input gets suggestions), rate-limited, escaped on output.
- **FR states:**
  - FR-020 partial: the public nomination is done; moderation is ticket 32, fuzzy duplicates 37, entry points 36.
  - FR-023 partial: the confirmation and consent are done for nominations; a nomination is visible only in the database until ticket 32 gives editors a queue.
  - FR-022: server validation and the rate limit for nominations are done.
- **Review fixes (Claude, 2026-10-31):** the two-axis `/code-review` of `c9d7cb6` found, and this lane fixed:
  - the acknowledgement mail could be sent to any address with visitor text in its subject (high): per-address limit, fixed subject;
  - IP-literal and internal websites passed (medium): named public host only, in code and in the table;
  - pending duplicates were folded, so a planted row could swallow a real one (medium): linked instead;
  - the whole gazetteer was read for every post, before the rate limit, and capped at 1000 rows (medium): read in pages and kept for 10 minutes;
  - a ticked consent was lost after an error (medium): the checkbox remounts with what was sent (e2e);
  - the checkbox touch target was 24px (medium): the label wraps it, 44px row (e2e);
  - code checks were weaker than the table checks (low): code points, a non-empty name key, a URL length cap;
  - no focus on the thank-you, no failure log (low): the heading takes focus (e2e); failures log the step, never the input;
  - the spec axis asked for website-domain duplicates, `possible_duplicate_of`, zod, and an S2 audit event: all added and tested.
- **Second review pass (Claude, 2026-10-31), on `70021d9`:** no critical or high finding. Fixed: the acknowledgement mail still carried the visitor's shop name and `+tag` addresses had separate limits (medium); the duplicate hint read `shops` with the service role (medium, ADR-0007 §1: now the anon client and `public_shops`); an overridden hint left no trace for the editor (medium: `hinted_shop_id`); the lows listed in LANE-LOG. Declined, with reasons, in LANE-LOG.
