# Owner decisions: what is new or changed since 2026-11-18 (2026-11-19)

Only items that are new or changed. Everything else in `OWNER-DECISIONS-2026-11-18.md` is unchanged and still open,
awaiting the owner; it is not repeated here (taxonomy, copy C-1 to C-8, legal L-1 and L-2, ticket 97's deviation, N-6's
credit layout). What staging itself needs
is `STAGING-DECISIONS-2026-11-19.md`.

| # | Decision | Recommendation | Evidence |
|---|---|---|---|
| O-1 | **Ticket 102's cause.** The mechanism is shown (Next.js 16.4.5's `"use cache"` handler compares tag expirations written with `Date.now` against monotonic entry times; the cache's own log shows the stale entry served after the invalidation) and reproduced (a wall clock 1.5 s behind gives run 1's three failures at its three assertions). What shifted the clock in run 1 is not shown. | Accept the cause as shown: the fix removes the layer whatever the trigger. | `evidence/102-freshness/README.md` |
| O-2 | **D-078: profiles read live**, not from `"use cache"` (also because that store is per server process: an erasure would not reach the others). Made by Claude within ADR-0007; +1.1 ms per profile locally. | Keep; or ask for a shared cache handler on one clock instead. | ADR-0007 amendment 2026-11-19 |
| O-3 | **D-079: phones show the Filters button from the first paint** (the inline form only without JavaScript), which removed most of Explore's layout shift. Before the page runs, the button opens nothing yet. | Keep; the alternative is the old swap and its layout shift. | `evidence/101-cls/README.md` |
| O-4 | **N-1, narrowed:** inline event handlers are now refused (`script-src-attr 'none'`); inline `<script>` elements stay allowed (nonces would end Partial Prerendering; hashes cannot cover Next.js's inline data). | Accept R-CSP as narrowed. | `evidence/64-csp/CSP-OPTIONS-2026-11-19.md` |
| O-5 | **N-2:** the beacon's counts are read only by the staff dashboard (database grants); nothing trust-critical reads them. | Accept the analytics-quality risk, with the platform's per-IP rule (LAUNCH-CHECKLIST J). | `SECURITY-N1-N4-2026-11-19.md` |
| O-6 | **N-3:** link previews are now kept per process by their content (65 ms → 5 ms for a repeat; never stale); share images are drawn every request. | Accept the remaining cost, with the per-IP rule on the image routes (J). | same |
| O-7 | **Staging with ticket 103 open.** The instruction puts mobile performance before staging; landscape phones still shift on load (CLS 0.33–0.79, ticket 103, P0). Staging's hosted checks (LAUNCH-CHECKLIST section 2) do not touch the landscape layout. | Fix 103 first, as the instruction says; or allow staging to start while 103 is worked on. | `evidence/101-cls/README.md` "Not fixed here" |
| — | **N-4: closed.** The advisory was withdrawn; the audit passes at its threshold without an exception. | Nothing to decide. | same |
| — | **N-5, as directed:** tiles are watched by several signals (RUNBOOK); counting the browser's tile failures is ticket 104 (P0, not built yet). | Nothing to decide now; thresholds with the tile host. | RUNBOOK "Monitoring and alerting" |
| — | **N-7, done:** demo previews and their link titles say "Demo:". | Nothing to decide. | `evidence/42-og/COMPARISON.md` |
| — | **N-8, as directed:** no client-address header is trusted until staging shows its provenance (LAUNCH-CHECKLIST A step 14). | Nothing to decide until the hosting choice. | STAGING S-12 |

New launch blockers, work rather than decisions: ticket 103 (P0, landscape phones still shift when the page runs) and
ticket 104 (P0, the browser's tile failures counted, N-5).

## The owner's rulings (second instruction of 2026-11-19), and what is still open

| # | Ruling | Now |
|---|---|---|
| O-1 | Accepted with a qualification: confirmed what was reproduced, not the original event that shifted the clock | Ticket 102 closed; D-078 and the evidence say so |
| O-2 | Settled by O-1 ("I accept D-078") | D-078 accepted; no caching layer on profiles without an equal guarantee |
| O-3 | **Approved**, on conditions (the Printed Atlas look, the compact search row, an accessible button, no jump, light and dark) | D-079 and docs/02 rule 9 say so; ticket 101 closed |
| O-4 | **Not approved**; a bounded risk recommendation asked for | `CSP-RISK-2026-11-20.md`: **open, for the owner's explicit decision before public launch** |
| O-5 | Conditionally approved | `SECURITY-O5-O6-2026-11-20.md`: conditions met; the hosted rate rule on staging pending |
| O-6 | Conditionally approved; protection asked for | Bounded drawing per server process, strictly per module instance (`SECURITY-O5-O6-2026-11-20.md`); the hosted per-IP rule pending |
| O-7 | Staging blocked until ticket 103 is fixed (and 104 done) | Both on main (`3b16232f`); the final regression and ticket 103's measurements on that tree: STATUS 2026-11-20; staging still needs the explicit authorisation and the accounts of `STAGING-DECISIONS-2026-11-20.md` |

**R-103 — resolved 2026-11-22 (D-081):** the owner approved "Explicit URL view selection wins. A fresh Explore link without a view parameter uses the approved mobile map-first default", with the view kept during active navigation; now 0 on every size. The record of 2026-11-20 follows. **R-103 (new, 2026-11-20, for the owner's decision; not accepted on the owner's behalf).** One case stays above ticket
103's 0.1 target. A List view kept only in the tab's session, on a new full load of a link without `view=list`,
shifts 0.30 at 844×390 (0 at 667×325): the server draws both sides, then the page widens the list over the map.
Reload, Back and any link with `view=list` open from the server without a shift; the representative matrix (240
cases) is 0. Options: (a) accept it as a bounded residual; (b) on a full load, follow the link and drop the session's
view (one condition in `components/discovery/results-shell.tsx`; the session's view then holds across client
navigation only); (c) a cookie so the server draws the view (the atlas sets no cookie today: an ADR). Claude
recommends (b); it changes an existing behaviour, so it waits for the owner.
