# 09: Shop profile: the complete public profile

**Priority:** P0 · **Milestone:** B · Discoverable atlas · **Size:** M
**Status:** done
**Blocked by:** 06 (Demo fixtures and guards)
**Sources:** FR-014 (core), FR-015, FR-029 (display), FR-042 (profile metadata) · spec §6 labels · COMPONENT-STATES §4 · COPY §6, §7 · D-025 profile design

**What to build:** The public profile shows what a visitor needs to judge a shop truthfully: capabilities with provision and dated evidence labels, separate ownership and review signals, freshness, explicit gaps and a safe website link.

**Demo:** Open /shops/demo-print-house-01 and /shops/demo-quick-print-10 at 390 and 1440 px.

## Boundaries
- **In:** Masthead (catalogue number, name, location-precision line), capability table (Capability · Group · Provision mark + word · Evidence label + date with the §6 tooltip; legend; stacked rows on phones), "Owner claimed · since {date}" and "Capabilities reviewed: {n} of {m} · {date}" as two separate signals computed from data, freshness note, "Not provided" for gaps, the city-level line "Shown at city level. The exact address isn't public.", branded media placeholder, metadata from real fields only, canonical URL, honest `LocalBusiness` JSON-LD with real fields only. The profile and its states read their copy from the message catalogue (`messages/en.json`, ticket 04).
- **Out:** Claim CTA (33), correction link (38), share action (24), mini-map (21), media (54), removal link (47).

## Acceptance criteria
- [x] D01 shows its five capabilities with the right provision, evidence and date; D10 and D14 show the city-level line and no coordinates in HTML or JSON-LD.
- [x] Claimed fixtures show "Owner claimed · since 14 Aug 2026"; the review count is a fact count, never a badge, percentage or stars, and the two signals never merge.
- [x] Tooltips are focusable, close on Esc and use §6 wording.
- [x] Contact email and phone appear only when permission and provenance allow (fixtures cover both cases).
- [x] JSON-LD validates and omits unknown fields; no description claims more than the source evidence.
- [x] Screenshots at 390 and 1440 match the approved profile design.
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S6 HTTP assertions; e2e with axe; screenshots attached to the ticket.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Lane `t09-shop-profile` (Claude, 2026-10-31, Node 24.14.1). TDD at two seams: pure modules (`lib/shops/signals.ts`, `lib/shops/json-ld.ts`, written red then green: `tests/unit/profile-signals.test.ts`, `tests/unit/profile-json-ld.test.ts`) and the HTTP and browser surface (`tests/e2e/profile.spec.ts`, `tests/e2e/shop-profile.spec.ts`). Evidence per criterion:**
  - **D01 capabilities; D10 and D14 city level:** D01's five capabilities show provision and evidence with dates (shop-profile.spec.ts S7). D10 shows "Shown at city level. The exact address isn't public."; its stored point appears neither in the HTML nor in the JSON-LD, which has no `geo` (profile.spec.ts).
  - **Signals:** "Owner claimed · since 14 Aug 2026" from `claim_status = approved` and `claimed_at`; "Capabilities reviewed: 1 of 5 · latest editor check 03 Sep 2026" from the editor-checked rows. Two separate regions; no badge, percentage or stars; an unclaimed shop shows no claim and "0 of n · no editor check yet" (unit and e2e).
  - **Tooltips:** each evidence label has an "About the {label} label for {capability}" button that opens a Popover with the §6 words, on click, tap and Enter, and closes on Esc with focus returned (profile.spec.ts, every project including WebKit and Firefox). A Popover rather than a hover tooltip, because tooltips do not open on touch (review finding; D-042).
  - **Contact:** shown only with a recorded permission and its provenance (`contact_permission_on`, `contact_source`; D-042): D01 email and phone link straight to the shop (`mailto:`, `tel:`); D07 has an address on file but no permission, so it stays private; others "Not public" (fixtures in `supabase/seed.sql`).
  - **JSON-LD:** `LocalBusiness` from public fields only; unknown fields omitted; `<` escaped (unit); parsed in e2e.
  - **Screenshots at 390 and 1440:** `docs/review/evidence/09-shop-profile/`, every Chrome width in light and dark (`PROFILE_EVIDENCE=1`), against `docs/brand/screenshots/profile/profile-claimed-*.png`. Out of scope and so absent: the map plate (21), Share (24), Suggest a correction (38), the removal link (47), the claim CTA (33), photos (54).
  - **ADR-0006:** shadcn Table, Popover and Button; the sheet stacks on phones (`cap-stack`, with explicit ARIA roles); brand tokens; axe clean and no overflow at every width and theme (e2e).
- **Data:** migration `20261031220000_profile_projection.sql` adds `catalogue_number` ("No. 001"), given on first publish and never reused, and the contact provenance columns; appends `place_slug`, `country` and `catalogue_number` to `public_shops` (pgTAP column allowlists updated; rollback documented). Canonical and Open Graph URLs are absolute from `NEXT_PUBLIC_SITE_URL` (`lib/site-url.ts`, `metadataBase`), which must be set.
- **Sources & freshness (review pass 2):** the COMPONENT-STATES §4 dated log, built only from recorded evidence dates (grouped by date, kind and source) and the approved claim date (`evidenceLog` in `lib/shops/signals.ts`, unit-tested; e2e checks D01's four entries). Breadcrumb is the shadcn Breadcrumb (also on `/design-system`). Every label and note reads from `messages/en.json`.
- **Not built, with the reason:** "Minimum order" and "Languages" rows and the shop type in the masthead ("Commercial printer") have no field in the schema yet; they come with the owner-edit fields (ticket 34 onward) and must not be shown as guesses. Products & clients show their evidence labels without an info button, as in the approved design.
- **FR states:** FR-015, FR-029 (display) and FR-042 (profile metadata) done; FR-014 partial (the mini-map is ticket 21).
