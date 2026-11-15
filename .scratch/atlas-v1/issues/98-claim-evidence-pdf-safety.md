# 98: Claim evidence: malware scan and safe handling of PDFs (release blocker)

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** M
**Status:** done
**Blocked by:** 53 (Private claim evidence documents)
**Sources:** owner ruling 2026-11-15 ("unscanned or suspicious PDFs must not be accessible through the normal editor evidence-viewing flow"; "Fail closed") · OWASP File Upload Cheat Sheet · FR-025, FR-051 · docs/05 ("AV checks if available")

**What to build:** PDFs are not taken as claim evidence unless the owner turns them on (`CLAIM_PDF_EVIDENCE=on`) with an isolated malware scanner configured; then a PDF is kept only after a structural check (defence in depth) and a clean scan. Editors open only documents that were made safe, for their own claim, each opening audited. Images (re-encoded) are always taken.

**Demo:** With the scanner on, a plain PDF is added and opens for an editor as a download; the EICAR test file inside a PDF, and a PDF with JavaScript, are refused; with the scanner off, the claim page asks for a JPEG or PNG and a PDF is refused.

## Boundaries
- **In:** the structural check (lib/pdf-check.ts), the ClamAV client (lib/malware-scan.ts, clamd's INSTREAM over TCP), the `checked` state per document (migration 0045), the claim-bound signed link and audited opening, strict download headers, the local scanner (compose profile `scanner`), CI's scanner step, the threat model (`docs/review/CLAIM-EVIDENCE-THREAT-MODEL.md`).
- **Out:** a production scanner service (needs hosting the owner approves; until then production takes images only); rendering PDFs to images (content disarm by rasterising needs a PDF renderer, a large subsystem the owner ruled out for evidence).

## Acceptance criteria
- [x] *(As defence in depth only: the review bypassed this check, so D-076 keeps PDFs off and ticket 100 carries the guarantee.)* A PDF is kept only when it is a whole, unencrypted PDF with no active content (scripts, launch, import or submit actions, remote go-to, embedded files, rich media, XFA), also behind `#xx` escapes and inside compressed object streams; what the check cannot read is refused.
- [x] No PDF is taken unless turned on with a scanner (off by default, and in any deployment until ticket 100: the deployment check refuses `CLAIM_PDF_EVIDENCE=on`, lane `t98-pdf-deploy-lock`, main `08ea0460`, `a930cd40`, `7c361c15`); when on, a PDF is kept only after a clean scan; an infected file, a scan error or timeout, a scanner over its limits or no configured scanner refuses it (fail closed), with one message for every refusal (no evasion oracle), and nothing refused is stored.
- [x] JPEG and PNG stay re-encoded without metadata; every document records how it was made safe (`reencoded`, `scanned` with the scanner's version).
- [x] Editors open only made-safe documents, for the claim named in a link signed for that claim, document and editor (five minutes); every opening is audited; a PDF is always a download under a fixed name, with `no-store`, `nosniff`, a sandbox CSP, `same-origin` resource policy and no referrer.
- [x] A PDF kept before this ticket (unchecked) is listed for editors but never served.

## Verification
- `tests/unit/pdf-check.test.ts`; `tests/integration/claim-documents.test.ts` against a running ClamAV (EICAR in a PDF, active content, a failed scan, no scanner, cross-claim, the audit, an unchecked PDF); `tests/e2e/claims.spec.ts`; pgTAP; two-axis `/code-review`.

## Definition of done
- [x] Every acceptance criterion checked, with the evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met.
- [ ] ~~**hosted:** a production scanner reachable only from the app, verified before PDFs are enabled in production (ticket 66's gate).~~ Not done, no hosted scanner exists: moved to ticket 100 (under D-076 no deployment takes PDFs before it, so launch does not wait for a scanner).

## Comments
- **Built (Claude, 2026-11-15), main `038a9338`, `11e4de0d`, `c98e9c02`:** see the commit messages and `docs/review/CLAIM-EVIDENCE-THREAT-MODEL.md`. **PDFs are off by default** (`CLAIM_PDF_EVIDENCE` unset; D-076, the owner's fallback): the security review bypassed the hand-written structural check, so it stays as hardened defence in depth and ticket 100 (a normaliser in the isolated scanner) comes before PDFs are turned on. Images (re-encoded) are always taken. clamd runs with `AlertExceedsMax`, `AlertEncrypted` and `ConcurrentDatabaseReload no`.
  - **Evidence:** `tests/unit/pdf-check.test.ts` 9 (the bypasses, linear time); `tests/integration/claim-documents.test.ts` 8 against ClamAV (EICAR in a PDF, active content, a failed scan, no scanner, PDFs off unless on, cross-claim, the audit, an unchecked PDF); `tests/e2e/claims.spec.ts` (an image added; the editors' route answers 404 to the claimant and signed out); pgTAP; the full E2E of 18:20 UTC (1437 passed, 0 failed, before the review fixes) and the final full E2E on main `867e70fb` (1421 passed, 2 failed after database timeouts under host load, 1159 skipped, 14 did not run; LANE-LOG), where `claims.spec` passed (3 passed, 27 skipped by its guards).
  - **Review (two-axis, 2026-11-15):** 1 high (the structural check's bypasses: answered by PDFs off by default and hardening), mediums fixed (clamd failing open on limits, CPU blow-up on hostile input), lows fixed (scanner version check, one refusal message, a table constraint).
  - **Done (Claude, 2026-11-15):** implementation and checks; the hosted scanner moved to ticket 100 (LAUNCH-CHECKLIST E), and every deployment refuses PDFs until ticket 100 (lane `t98-pdf-deploy-lock`, main `08ea0460`, `a930cd40`, `7c361c15`: `pnpm check` exit 0, 466 unit; `pnpm build` exit 0).
