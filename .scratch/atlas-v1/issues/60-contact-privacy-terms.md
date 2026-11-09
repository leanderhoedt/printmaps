# 60: Contact, privacy and terms pages

**Priority:** P0 · **Milestone:** E · Launch readiness · **Size:** S
**Status:** done
**Blocked by:** 04 (Site chrome), 47 (Removal and privacy requests)
**Sources:** FR-002 (`/contact` with `CONTACT_EMAIL`; production build fails if unset), FR-052 (1), FR-030 · docs/05 consent and third parties (map provider disclosure) · D-010

**What to build:** Visitors reach the team, read how their data is handled and find the removal-request route from every page.

**Demo:** Open /contact, /privacy and /terms; build for production without `CONTACT_EMAIL` and read the failure.

## Boundaries
- **In:** `/contact` with `CONTACT_EMAIL` (production build fails when unset) and the privacy-request entry point; `/privacy` and `/terms` from Markdown marked "pending legal review", with the maker credit, a controller placeholder (never invented) and the map provider disclosure; complete footer links (methodology, privacy, terms, corrections `/methodology#corrections`, contact).
- **Out:** Final legal texts (owner and counsel).

## Owner blockers
- Production only: controller identity, privacy notice and terms (D-010); stubs until supplied, and launch stays blocked. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] A production build without `CONTACT_EMAIL` fails (test).
- [x] Footer links resolve (crawl test); the removal route is reachable from /contact and the footer.
- [x] Pages are clearly marked pending legal review; no company data is invented.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S8 build-guard test; e2e with axe.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from D-037 (Claude, 2026-10-31):** the privacy notice names Cloudflare Turnstile, which processes the visitor's IP and browser signals on `/login` (docs/AUTH.md).
- **Done (Claude, 2026-11-09, lane `t60-legal-pages`), evidence per criterion:**
  - **A production build without `CONTACT_EMAIL` fails:** `next.config.ts` runs `contactEmailProblem` (`lib/contact.ts`), as it runs the demo guard: any build that is not the labelled local demo needs a valid address; `tests/unit/contact.test.ts` (missing, empty and malformed addresses fail; an address passes; the local demo may build without one, and `/contact` then says the address comes before launch).
  - **Footer links resolve; the removal route from /contact and the footer:** the footer is complete (Methodology · Privacy · Terms · Corrections · Contact · Press · Removal and privacy, COPY §4); `tests/e2e/legal-pages.spec.ts` reads the footer's links and gets 200 for each, and follows /contact to `/removal`.
  - **Marked pending legal review; no company data invented:** `content/pages/privacy.md` and `terms.md` open with "Pending legal review", name the controller, the bot check and the mail provider as still to be confirmed (D-010), carry the maker credit, and disclose that the map is drawn from data the atlas serves itself; the e2e checks the marking and that no company form, address or VAT-like number appears; the content lint covers both.
  - **ADR-0006:** Server Components only, the shared `SystemPage` and `EditorialArticle`, shadcn `Button`; axe and widths on every project.
- **Blocked on the owner (D-010):** the controller's identity, the final privacy notice and terms, and the production contact address; launch stays blocked until then.

