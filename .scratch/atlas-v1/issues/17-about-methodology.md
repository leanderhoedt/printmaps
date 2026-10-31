# 17: About and methodology pages

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** S
**Status:** done
**Blocked by:** 04 (Site chrome)
**Sources:** FR-043, FR-030, FR-032 · COPY §2, §9, §12 · ADR-0005 (distance limits) · docs/05 (public explainers)

**What to build:** Visitors can read who builds the atlas, how shops get in, how ranking works with its complete list of inputs, and what every label means.

**Demo:** Open /about and /methodology.

## Boundaries
- **In:** `/about` and `/methodology` from Markdown in `content/`: the FR-011 formula and exhaustive input list, label meanings (spec §6), spotlight rules, D-028 distance with its limitations, PREPTA ownership, how to correct or request removal; "Who builds Print Shop Atlas" with the COPY §9 text marked pending PREPTA confirmation; maker credit; navigation and footer links.
- **Out:** Press (46), legal pages (60).

## Owner blockers
- Production only: PREPTA confirms its product description (COPY §9, D-008); the text stays marked pending until then. Local adapters, fixtures and tests proceed without it.

## Acceptance criteria
- [x] Both pages render from content files; a content lint rejects COPY §12 phrases such as "independent" as a claim.
- [x] Methodology lists every ranking input and states that claim status, PREPTA relationship, media, completeness, capability count and recency are never inputs.
- [x] The maker credit is visible on both pages (J8).
- [x] Headings are semantic and axe is clean.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- E2E J8 subset; content lint test.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments

- **Lane `t17-about-methodology` (Claude, 2026-10-31, Node 24.14.1). Evidence per criterion:**
  - **From content files:**
    - `lib/editorial.ts` (server-only) reads `content/pages/about.md` and `content/pages/methodology.md`; `components/editorial/markdown.tsx` parses and renders them in the system-page layout.
    - marked's lexer turns the Markdown into tokens, and each token becomes a brand-styled element; nothing is injected as an HTML string. Tables use the shadcn Table, and body links are underlined in the link colour.
    - Markdown outside the format throws, so `next build` fails instead of a page losing text. That covers raw HTML, images, quotes, code, rules, nested or multi-paragraph list items, links that are neither site paths nor safe https URLs, and formatting in a heading or the lede. Test: `tests/unit/editorial-markdown.test.tsx`.
    - `{#id}` fixes an anchor (`/methodology#corrections` from the footer).
  - **Content lint:** `tests/unit/content-lint.test.ts` scans every page and `messages/en.json`. It rejects the COPY §12 "never say" phrases, "independent", "independently" or "independence" as a claim (except the canonical "Not independently checked") and PREPTA as a "partner". A self-test covers each rule.
  - **Ranking inputs:** the methodology lists the FR-011 order (exact name or alias, prefix, trigram similarity ≥ 0.3, distance to the anchor, name, id; without text: distance, name, id). It names these as never inputs: payment, claim status and ownership, any PREPTA relationship, evidence level, media, completeness, capability count and recency (FR-011, ADR-0005 §3, spec §3). It opens with the COPY §2 methodology one-liner. Test: "/methodology lists every ranking input …".
  - **Labels:** all eight labels with the spec §6 and COPY §6 tooltips, tested word by word for the three disclaimers.
  - **Other sections:**
    - how shops get in (suggestions, licensed imports approved per batch; claims link an owner, they add no shop);
    - coverage and sources ("not complete", docs/05);
    - spotlights (editorial grounds, only with the shop's permission);
    - D-028 distance with its limits, the 25% land-area rule and the zoom-out note (ADR-0005);
    - corrections and removal (anyone, no account, editor review, access, correction, restriction and removal requests; the forms are marked as being built);
    - "Who builds Print Shop Atlas".
  - **About:**
    - It carries the COPY §9 PREPTA text. The text, including what PREPTA can see, is marked pending confirmation by PREPTA and legal review before launch (D-008, D-010).
    - It says the atlas is not complete (COPY §3), and it makes no claim of verification.
  - **Maker credit (J8):** in the page and the footer of both routes. Test: "${path}: the maker credit …" (`@journey`, also on WebKit and Firefox).
  - **Chrome:** About is in the primary nav. Methodology and Corrections are in the footer (`lib/site-nav.ts`, labels from the catalogue). Tests: the chrome crawl (no dead links) and "the chrome links to both pages …".
  - **Headings and axe:** one h1, then h2s with no skipped levels; axe is clean and there is no horizontal overflow at every width and theme. Server Components only, no new client code.
- **Results (after the review fixes, Node 24.14.1):** `pnpm check` 0 (69 unit) · `pnpm test:e2e` 0 (265 passed, 83 skipped server-only duplicates) · `pnpm budget` 0 (both routes 187.5 kB, the same as other pages; baselines added with `--update`). Review: LANE-LOG `t17-about-methodology`.
- **Before launch:** the pages describe the product at launch (suggestions, claims, search, labels). The launch checklist (ticket 66) must confirm that each described feature exists. Only the correction forms are marked as being built, because the footer already links there.
- **FR states:**
  - FR-043: About and Methodology done (Press is ticket 46, legal pages ticket 60).
  - FR-030: About page part done.
  - FR-032: the public explanation of ranking neutrality done; the ranking tests come with ticket 08.
- **Owner blocker resolved (2026-10-31, D-038):** the owner supplied the PREPTA description, checked against prepta.app. About uses it with "do not depend on" in place of "are independent of" (COPY §9 and §12), and the pending marker is removed. The PREPTA URL for the credit is still an owner input (D-008).
