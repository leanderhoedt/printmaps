# 105: Signed out, the claim's evidence step was an empty page without JavaScript

**Priority:** P1 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** done
**Blocked by:** none
**Why P1:** a defect found by the audit and fixed at once; P1 because the claim works with JavaScript and the sign-in step is linked from the claim page.
**Found by:** the J6 axe audit (`tests/e2e/audit.spec.ts`), 2026-11-19, which failed at seven projects once timing changed.
**Sources:** ticket 33 (claims) · ticket 65 (J6) · docs/02 rule 9 (progressive enhancement)

**What was wrong:** `/shops/<slug>/claim/evidence` signed out answered 200 with its redirect to the sign-in step inside
the streamed body (the page's `redirect()` runs after the static shell has gone out). With JavaScript the browser
followed it a moment after load; without JavaScript the page stayed empty (no `<main>`, no heading). The audit only
passed when the redirect happened to win the race.

**What to build:** Proxy answers a signed-out GET or HEAD of the evidence step with a 307 to the claim's sign-in step (no session
cookie at all; the page still checks the session itself). `tests/e2e/claims.spec.ts` checks the 307 and the landing
page without JavaScript.

**Demo:** Signed out and without JavaScript, `/shops/<slug>/claim/evidence` lands on the claim's sign-in step.

## Boundaries
- **In:** the signed-out redirect in Proxy for GET and HEAD; its e2e.
- **Out:** the evidence step itself; it still checks the session on the server.

## Acceptance criteria
- [x] Signed out, with and without JavaScript, the evidence step lands on the sign-in step (e2e, 2026-11-19).
- [x] The J6 audit of the claim steps passes at every project (claims and audit specs 238 passed, 0 failed).
- [x] The final full E2E passes.

## Verification
- The claims and audit specs at every project; the full E2E; two-axis `/code-review` (with ticket 101's lane).

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.

## Comments
- **Final full E2E (Claude, 2026-11-19), main `c192e4d7`:** the claims and audit specs passed at every project that
  runs them, in all seven runs; runs 1, 2, 5, 6 and 7 passed whole (STATUS 2026-11-19).
