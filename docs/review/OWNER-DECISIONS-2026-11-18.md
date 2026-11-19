# Owner decisions before a staging validation (2026-11-18)

One list of everything that waits for the owner. New items first. Items already put to the owner and unchanged since
are listed once, by reference, without asking again.

## New since 2026-11-15

| # | Decision | Recommendation | Where it is written |
|---|---|---|---|
| N-1 | **Script policy residual risk (R-CSP, D-077).** The policy allows inline scripts: nonces would make every page dynamic (no Partial Prerendering), and SRI covers only script files (tested). Script injection is stopped by React's escaping, not the policy. | Accept R-CSP; revisit when Next.js offers nonces with Partial Prerendering. | `docs/review/SECURITY-VERIFICATION-2026-11-15.md` §6, `docs/review/evidence/64-csp/SRI-EXPERIMENT.md` |
| N-2 | **F4: the activity beacon can be inflated** (staff-only indicative counts); no per-client limit without keeping addresses. | Accept, with the platform rate rule on `/api/activity` verified on staging (LAUNCH-CHECKLIST J). | SECURITY-VERIFICATION §6 |
| N-3 | **F5: link-preview and share images are public CPU-heavy renders,** uncached so a suppression shows at once. | Accept, with the platform rate rule on the image routes verified on staging (J). | SECURITY-VERIFICATION §6 |
| N-4 | **picomatch high advisory (GHSA-fc5q-39xc-vjpf):** no fixed release exists; reached only through tooling (vite/vitest, typescript-eslint, the shadcn CLI), never at runtime. `pnpm audit:deps` fails until then. | Accept as a documented exception until picomatch 4.0.8 is published, then upgrade. | SECURITY-VERIFICATION §6 |
| N-5 | **Map tile errors in browsers are not collected.** A browser-side failure (network, CSP, provider) is seen only in that browser's console; the tile host's 5xx and an uptime check are the signals. A collector would be a new public endpoint. | Accept the tile host's signals as the monitoring for tiles (ticket 66 In list), revisit with ticket 22. | RUNBOOK "Monitoring and alerting" |
| N-6 | **OG maker credit layout:** the credit now sits under the wordmark at 14 px (wordmark 36 px, mark 52 px) instead of inline at 12 px under a 30 px wordmark, the arrangement of the approved social templates. About 17% taller x-height in a square thumbnail. | Approve, or keep the approved inline 30/12. | `docs/review/evidence/42-og/COMPARISON.md` "Maker credit readability" |
| N-7 | **Demo status at 140 px thumbnails:** only the title is legible there. Demo previews cannot reach a crawler (demo mode runs only with a local site). | Leave as is; or put "Demo" in demo previews' titles. | COMPARISON.md "Demo status" |
| N-8 | **Ticket 97's deviation:** the fix is in the test setup (Playwright's viewport override in Google Chrome), not the app. | Accept; real-phone touch scrolling stays in ticket 67. | ticket 97 |
| N-9 | **The hosting platform's client-address header** (`CLIENT_IP_HEADER`), if the atlas runs behind more than one proxy. | Decide with the hosting choice; verify on staging (A step 14). | `docs/AUTH.md`, LAUNCH-CHECKLIST A |

## Unchanged since 2026-11-15 (not asked again)

- **Taxonomy:** the 12 rows of `docs/review/TAXONOMY-OWNER-APPROVAL-2026-11-15.md`. Ticket 03 stays blocked and ticket
  62 needs info ("Serves the trade") until they are decided. Nothing is approved on the owner's behalf (D-074).
- **Copy:** rows C-1 to C-8 of `docs/review/COPY-REVIEW-2026-11-15.md`.
- **Legal:** L-1 (whether to state the GDPR Art. 12(3) time limit) and L-2 (backups), pending counsel.
- **Hosting and providers:** Cloudflare account (R2 gate, tiles, Turnstile; never Ella's), mail provider (DP-29),
  hosting project and region, domain (D-001), monitoring provider and alert channel, Neon production branch, the PDF
  scanner host (only with ticket 100).
- **Deployment:** no deployment, DNS change or launch is authorised; a staging validation needs its own authorisation.
