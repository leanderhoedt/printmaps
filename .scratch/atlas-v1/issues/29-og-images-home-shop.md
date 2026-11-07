# 29: Link-preview images for home and shop profiles

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** ready-for-agent
**Blocked by:** 09 (Shop profile), 25 (Publish, suppress, restore)
**Sources:** FR-017, FR-040 (home, shop), FR-049 · docs/04 (Open Graph) · D-025 OG designs · docs/03 decision point (image renderer ADR) · D-033 (professional previews on Reddit, messaging apps and social platforms)

**What to build:** Links to the atlas and to shop profiles unfurl as professional, on-brand previews on Reddit, messaging apps and social platforms, built from public data only.

**Demo:** Open the preview images for / and for /shops/demo-print-house-01; paste the profile link into a link-preview checker.

## Boundaries
- **In:** ADR-0008 for the image renderer (Next.js ImageResponse/Satori with embedded fonts); Next.js `opengraph-image` metadata routes for home and shop at 1200×630 (not under `/api`, so robots rules never block them) per the approved designs; maker credit; shop name, place and confirmed capabilities with evidence wording; demo watermark in demo mode; no contact data; unpublished or suppressed → 404 and no image; cache tags registered with the publishing service; Open Graph and Twitter meta on home and profiles.
- **Out:** City and capability previews (42), share downloads (45).

## Acceptance criteria
- [ ] PNG 1200×630 with correct headers; all text comes from database fields (test compares with the record).
- [ ] A suppressed or unknown shop returns the identical 404; suppressing a published shop invalidates its image (test through 25).
- [ ] Images render without a session and contain no private fields.
- [ ] Meta tags are valid (og:title per COPY §10; absolute og:image from `NEXT_PUBLIC_SITE_URL`).
- [ ] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 and S6 integration tests with byte checks; visual comparison with the approved designs.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [ ] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [ ] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Hand-off from ticket 25 (Claude, 2026-11-07):** a listing change expires `shop:<id>` and `shops:list` (`publicTags` in `lib/listings.ts`, called by `app/admin/listings/actions.ts`); tag a cached shop image with `shopTag(id)` so it follows publishing, suppression and precision changes.
