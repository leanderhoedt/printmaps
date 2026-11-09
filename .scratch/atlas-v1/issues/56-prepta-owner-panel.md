# 56: PREPTA resource panel for shop owners

**Priority:** P0 · **Milestone:** D · Shop participation · **Size:** S
**Status:** done
**Blocked by:** 44 (Aggregate analytics), 48 (Owner dashboard)
**Sources:** FR-031, FR-033 (static UTM, no identifiers), FR-032 · COPY §9 (panel copy and condition) · D-008 · docs/04 brand disclosure and commercial boundaries · D-033 (owners discover PREPTA tools through transparent, optional integration)

**What to build:** Claimed owners discover relevant PREPTA tools through a clearly labelled, optional panel in their dashboard. It is never required, and never appears in search, the map or profiles.

**Demo:** With `NEXT_PUBLIC_PREPTA_URL=https://prepta.example` and approved content, open the owner dashboard; remove either and reload.

## Boundaries
- **In:** An owner-only dashboard panel labelled "Provided by PREPTA" with the COPY §9 text, shown only when `NEXT_PUBLIC_PREPTA_URL` is configured and approved PREPTA product content is present (FR-031: "only after verified working URL and product claims are supplied"); the dashboard itself is open only to approved owners; an outbound link with documented static UTM parameters only; the `prepta_resource_opened` aggregate event (44); no effect on claiming, editing, publishing or ranking.
- **Out:** Any PREPTA placement elsewhere (forbidden by COPY §9).

## Owner blockers
- Production only: a verified PREPTA URL and approved product copy (D-008); the panel stays hidden until supplied. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] TEST-SEAMS S8: without the variable the panel is absent; with the test-only `https://prepta.example` and approved content it shows "Provided by PREPTA"; with approved content missing it is absent.
- [x] The link carries only the documented UTM parameters, with no user, shop or session identifier (FR-033).
- [x] Ranking-invariance tests still pass and no PREPTA string appears in search, map or profile main content (test).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S8 config-gate test; S1 invariance; e2e.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Done (Claude, 2026-11-09, lane `t56-prepta-panel`), evidence per criterion:**
  - **S8 config gate:** `preptaPanel` (`lib/prepta.ts`) shows the panel only with an https `NEXT_PUBLIC_PREPTA_URL` and the owner's approved claim (`content/prepta/owner-panel.md`, `approved_by` and `approved_on`); `tests/unit/prepta-panel.test.tsx`: unset, empty, http, `javascript:` → absent; the test-only `https://prepta.example` with an approved claim → present, rendered on the server with "Provided by PREPTA", the claim, a new-tab link with no referrer and `data-prepta`; an unapproved or missing claim → absent. As shipped the claim is unapproved, so the panel is absent everywhere; `tests/e2e/dashboard.spec.ts` checks the owner page has none. A malformed claim file hides it (logged), never breaking the page.
  - **Only documented parameters, no identifier (FR-033):** any configured query and hash dropped; only `utm_source=print-shop-atlas`, `utm_medium=referral`, `utm_campaign=owner-panel` (unit); `rel="noopener noreferrer"` and `referrerPolicy="no-referrer"`, since the page address names the listing; the beacon sends `prepta_resource_opened` with nothing else.
  - **Ranking invariance; no PREPTA in search, map or profiles:** the ranking code is untouched and its S1 tests run in the suite; `tests/e2e/prepta-placement.spec.ts`: Explore's main content and every same-origin data response it loads (the map's included), and two profiles' main content, never name PREPTA, while the footer credit does.
  - **ADR-0006:** a Server Component on the owner page (no client code), tokens only, a 44px link target.
- **Blocked on the owner (D-008, D-050):** the verified PREPTA URL, the approval of the claim text, and whether the panel should link to a separate preflight page. Until then the panel is absent; its present state is verified by the server-render unit test, and a page-level axe pass of it needs a build with the URL and the approved claim.
- **Hand-off from the owner's D-055 ruling (Claude, 2026-11-09):** the panel links to PREPTA's free checker, `https://prepta.app/tools/print-file-checker` (verified that day; its claims quoted in D-055), instead of the footer's homepage URL. To build in a small lane: the destination and the text in `content/prepta/owner-panel.md` (the destination on the configured PREPTA origin), still hidden until the owner approves the exact text. Draft for approval: "Checking a customer's file before it goes to press? PREPTA, the team behind Print Shop Atlas, has a free file checker: one file at a time (PDF, JPG, PNG, TIFF, HEIC, SVG, AI, EPS or PSD, up to 100 MB), no account. It shows what it finds and changes nothing; a corrected production file is part of PREPTA's paid service. Optional, and never needed to claim, edit or publish your listing."
- **D-055 built (Claude, 2026-11-09, lane `prepta-checker-link`):** `content/prepta/owner-panel.md` carries `path: /tools/print-file-checker` (approved with the text) and the draft above; `preptaPanel` links to that page on the configured PREPTA origin only (a plain absolute path, or the file fails to parse), with the same three referral parameters and no referrer. The link reads "Open PREPTA's free file checker". Still hidden: the owner approves the exact text (`approved_by`, `approved_on`) and sets `NEXT_PUBLIC_PREPTA_URL=https://prepta.app/` at deployment. Tests: `tests/unit/prepta-panel.test.tsx`.

