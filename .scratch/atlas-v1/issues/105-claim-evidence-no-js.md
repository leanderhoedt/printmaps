# 105: Signed out, the claim's evidence step was an empty page without JavaScript

**Priority:** P1 · **Milestone:** E · Launch readiness · **Size:** XS
**Status:** ready-for-human (fixed on lane `claim-evidence-signin-redirect`; closes when it lands and the final full E2E passes)
**Blocked by:** none
**Found by:** the J6 axe audit (`tests/e2e/audit.spec.ts`), 2026-11-19, which failed at seven projects once timing changed.
**Sources:** ticket 33 (claims) · ticket 65 (J6) · docs/02 rule 9 (progressive enhancement)

**What was wrong:** `/shops/<slug>/claim/evidence` signed out answered 200 with its redirect to the sign-in step inside
the streamed body (the page's `redirect()` runs after the static shell has gone out). With JavaScript the browser
followed it a moment after load; without JavaScript the page stayed empty (no `<main>`, no heading). The audit only
passed when the redirect happened to win the race.

**Fix:** Proxy answers a signed-out GET or HEAD of the evidence step with a 307 to the claim's sign-in step (no session
cookie at all; the page still checks the session itself). `tests/e2e/claims.spec.ts` checks the 307 and the landing
page without JavaScript.

## Acceptance criteria
- [x] Signed out, with and without JavaScript, the evidence step lands on the sign-in step (e2e, 2026-11-19).
- [x] The J6 audit of the claim steps passes at every project (claims and audit specs 238 passed, 0 failed).
- [ ] The final full E2E passes.

## Comments
