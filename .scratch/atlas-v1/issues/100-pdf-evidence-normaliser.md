# 100: PDF claim evidence through a normaliser in the isolated scanner

**Priority:** P1 · **Milestone:** D · Shop participation · **Size:** M
**Status:** needs-triage
**Blocked by:** 98 (Claim evidence PDF safety)
**Why P1:** PDFs are off by default; claimants send photos or scans (JPEG, PNG), so launch does not wait for this. It gives claimants PDFs back safely.
**Sources:** ticket 98's review (2026-11-15: the hand-written structural check can be bypassed) · owner ruling 2026-11-15 ("A lightweight isolated scanning service is preferable"; "Do not introduce a large PDF processing subsystem")

**What to build:** Before PDFs are turned on, rewrite each PDF inside the isolated scanner container with a maintained PDF tool (for example qpdf: decompress, disable object streams, drop JavaScript, actions, attachments and forms) and check and scan the rewritten file; the app keeps only the rewritten file.

**Demo:** A PDF with hidden JavaScript in a typeless object stream comes back without it; the review's bypass cases are refused or neutralised.

## Boundaries
- **In:** the scanner image (ClamAV plus the normaliser, one container, no network egress), the app's call to it, tests with the review's bypass corpus.
- **Out:** rendering PDFs to images; any new hosted service beyond the one scanner container (owner approval).

## Acceptance criteria
- [ ] Every bypass case from ticket 98's review is refused or neutralised by the normaliser, tested.
- [ ] The app stores only the normalised file; a normaliser or scan failure refuses the upload (fail closed).
- [ ] The owner turns PDFs on (`CLAIM_PDF_EVIDENCE=on`) only after the hosted scanner is verified (ticket 66's gate, LAUNCH-CHECKLIST E); this ticket lifts the deployment lock in `lib/deployment-env.ts` (any deployment refuses `CLAIM_PDF_EVIDENCE=on` until then, D-076) and puts back its narrower check: `on` needs `CLAMD_URL`, tested.
- [ ] Moved from ticket 98: a hosted scanner reachable only from the app, verified (LAUNCH-CHECKLIST E) before PDFs are on in any deployment.

## Verification
- Integration tests against the scanner container; two-axis `/code-review`; a security review of the container's isolation.

## Definition of done
- [ ] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met.

## Comments
