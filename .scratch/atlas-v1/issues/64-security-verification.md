# 64: Security verification against the threat model

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** M
**Status:** ready-for-human
**Blocked by:** 02 (Offline setup, CI and quality gates), 15 (Pagination, sort, API limits), 18 (Map completeness), 19 (Unified specialty search), 21 (Profile mini-map), 22 (Production basemap), 27 (Use my location), 31 (Renames, merges, archive), 34 (Landscape side panel), 35 (Landing map-first on phones), 36 (Add-a-shop entry points), 42 (Link previews: city and capability), 46 (Press kit), 49 (Unclaim, delete, disputes), 51 (Owner capability edits), 56 (PREPTA owner panel), 58 (Reporting and stale queue), 59 (Personal-data export), 60 (Contact, privacy, terms), 61 (Retention purge), 62 ("Serves the trade" filter), 63 (Licensed media in share assets)
**Sources:** FR-049, FR-053, FR-024, FR-019 · docs/05 abuse threat model and minimum security controls · docs/03 authorization and security · spec §8 scenarios 5 and 7 · docs/06 CI (dependency and security)

**What to build:** Before launch, every attack in the threat model has a named, passing automated test and the whole public surface is checked for leaks. Each earlier ticket already tested its own inputs; this ticket closes the gaps.

**Demo:** Run the security suite; read one test per threat-model row.

## Boundaries
- **In:** One test per docs/05 threat row (fake listing, ownership hijack, XSS, SSRF with no server-side fetch of user URLs or egress filtering if one is introduced, unauthorised owner edits, private evidence leakage, viewport DoS caps, copyright takedown, accidental sales list with no export of owner contacts); open-redirect allowlist; enumeration-safe responses; scenario 7 end to end across every public surface (page, API, sitemap, link previews, place and capability pages); security headers; dependency audit and secret scan clean.
- **Out:** Third-party penetration testing (owner decision).

## Acceptance criteria
- [x] A named test exists for every threat-model row and all pass (SECURITY-VERIFICATION §1 and §6: G1–G11 added, 2026-11-18; the full E2E on main `3f22ee93`, run 2: 1,673 passed, 0 failed. In run 1, T3's test `e/report-publishing.spec.ts:36` failed with ticket 102's stale profile).
- [ ] Scenario 7 passes on every public surface: `e/publishing.spec.ts` (with G8's capability page, suggestions and city preview) passed in both full runs, but ticket 102 (a profile keeping the first of two quick changes, FR-048) is open; ticked when 102 is fixed.
- [ ] Dependency audit and secret scan show no high or critical issue, or documented exceptions the owner accepted.
- [ ] Every new input is validated on the server, authorised by role and RLS, rate-limited where public, and escaped on output.

## Verification
- Full suite run with exit codes recorded in STATUS.
- Standard gates (spec.md §6): `pnpm check`; security tests for every new input and write path (S2/S4); two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from the e2e skip inventory (Claude, 2026-10-31, `docs/review/E2E-SKIPS.md`):** before launch, run the once-only checks against the production build on staging: the S6 404 identity, `no-store`, RSC and HEAD, the service-role bundle scan, the favicon and chrome-link wiring, and the press downloads. The S7 client-navigation test already runs on WebKit and Firefox (`oncePerEngine`).
- **Hand-off from ticket 15 (Claude, 2026-11-07):** `/api/shops` is public and has no application rate limit: its cost is capped (50 rows, 25 square degrees, a 2 s statement timeout; `docs/review/evidence/15-pagination/search-scale.md`), and the per-client limit belongs to the deployment platform's firewall. Verify that rule on staging, with the 400 cases of `tests/e2e/api.spec.ts`.
- **Hand-off from ticket 19 (Claude, 2026-11-10):** `GET /api/search/suggest` is public in the same way (one name search capped at four rows per call; the box asks once per 250 ms pause in typing and aborts the previous request, which does not stop the server's work). Put it under the same platform rule as `/api/shops` and verify it on staging.
- **Hand-off from ticket 50 (Claude, 2026-11-13):** check the upload Route Handlers (`/dashboard/shops/[id]/media/upload`, `/admin/media/upload`: same-origin, Content-Length before the body, Proxy buffering 5 MB) and the private file routes' headers in the hosted environment. Also: the CSV import form (`components/admin/import-preview.tsx`) has no `method`, so before JavaScript loads a submit is a GET that puts the source fields in the URL; give it `method="post"` (as the media form now has).
- **Progress (Claude, 2026-11-15):** `docs/review/SECURITY-VERIFICATION-2026-11-15.md`: a threat-to-test matrix (25 rows: 17 covered, 8 partial, 0 gap after the headers), the hand-offs (all 5 open: staging checks, platform rate rules H2, H3, H5, hosted upload checks), `pnpm audit:deps` exit 0 (0 critical, 0 high; 1 moderate, 1 low, tooling), `pnpm secrets:scan` exit 0. Fixed: F1 (medium) site-wide security headers (main `14b72efa`, `d8f4209d`; `tests/e2e/security-headers.spec.ts`). **Still open:** the gap tests G1–G10 listed there, F2–F5 (lows: X-Forwarded-For trust, the CSV form's method, the beacon's header check, image routes' rate), a script policy with nonces, the platform rate rules (LAUNCH-CHECKLIST J). Status unchanged.
- **Gap tests, findings and CSP (Claude, 2026-11-18), lane `t64-gap-tests`, main `3f22ee93` (with the lanes after it):** G1–G11 added and passing (SECURITY-VERIFICATION §6, per test); F2 fixed (`CLIENT_IP_HEADER` or the last `x-forwarded-for` entry), F3 fixed (the CSV form posts); F4 and F5 written as bounded risks for the owner; the full content security policy set (D-077), with every e2e page failing on a violation; SRI tried and recorded; Next.js 16.4.3 → 16.4.5 for two moderate advisories (lane `deps-next-16-4-5`). `pnpm secrets:scan` exit 0 after allow-listing G9's made-up key; `pnpm audit:deps` exit 1 on the picomatch high (no fixed release; tooling only). **For the owner** (`docs/review/OWNER-DECISIONS-2026-11-18.md` N-1 to N-4): accept R-CSP, F4, F5 and the picomatch exception; then the third criterion can be ticked. **Hosted, still open:** the platform rate rules (H2, H3, H5; LAUNCH-CHECKLIST J) and the staging once-only checks (H1, H4a); the fourth criterion's rate limits depend on them.
- **2026-11-19 (Claude), the owner's N-1 to N-4 reassessed** (`docs/review/SECURITY-N1-N4-2026-11-19.md`): N-1 narrowed
  (`script-src-attr 'none'`, tested; inline `<script>` elements still allowed, options compared in
  `evidence/64-csp/CSP-OPTIONS-2026-11-19.md`); N-2 shown not to reach any trust-critical decision; N-3 link previews
  kept by content (never stale), the image routes added to LAUNCH-CHECKLIST J; N-4 closed (advisory withdrawn, audit
  exit 0). Decisions left: `OWNER-DECISIONS-2026-11-19.md` O-4 to O-6. Ticket 102 (this ticket's second criterion) is
  fixed on main `69fac5c6`; the final full E2E is recorded in STATUS.
- **2026-11-20 (Claude), the owner's rulings of 2026-11-19:** O-4 not approved: the bounded risk recommendation for
  the owner's explicit decision before public launch, with the effective policy and the threat model, is
  `docs/review/CSP-RISK-2026-11-20.md` (open); a unit guard keeps the code free of HTML from data
  (`tests/unit/html-sinks.test.ts`). O-5 and O-6 conditions met where the code can meet them
  (`docs/review/SECURITY-O5-O6-2026-11-20.md`: images drawn per request are bounded per server process, strictly per module instance); the hosted rate
  rules stay pending (LAUNCH-CHECKLIST J). Ticket 102 closed. Every e2e test now also fails on an error page (owner's
  section 11).
