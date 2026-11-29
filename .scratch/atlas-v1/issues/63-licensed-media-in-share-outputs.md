# 63: Licensed logos and photos in share assets and social templates

**Priority:** P0 · **Milestone:** C · Organic distribution · **Size:** M
**Status:** done
**Blocked by:** 43 (Editor social generator), 54 (Media on profiles), 55 (Owner share kit)
**Sources:** FR-018 ("with licensed shop logos only"), FR-016 (`allowed_uses` share_assets) · docs/04 (graphic inset of a licensed photo) · D-025 share templates · FR-041 ("approved image rights") · docs/04 ("shop logo/photo used only if approved")

**What to build:** Where a shop has approved media whose `allowed_uses` include share assets, share images and editor templates can show its logo or photo with credit.

**Demo:** For D23, generate share assets and an editor template with and without approved share media.

## Boundaries
- **In:** Logo and photo slots in the share renderer and editor templates, used only for media with `allowed_uses` including `share_assets`; credit included; unchanged fallback otherwise.
- **Out:** New templates.

## Acceptance criteria
- [x] Only share_assets-allowed media appears (test with D23).
- [x] Credit is included; outputs without such media are unchanged.
- [x] Editors can choose approved images in the social generator; only media allowed for share assets are offered (FR-041).
- [x] Meets ADR-0006 "Ticket requirements": real shadcn/ui components added with the pinned CLI, or custom domain components that compose them (no look-alikes, no second UI library); brand tokens only (no raw hex, arbitrary colour or shadow, default palette or shadcn look), with a shared branded variant for repeated patterns; Server Components by default and `"use client"` only for interaction; MapLibre through `next/dynamic` with the list fallback wherever a map appears; search, ranking and authorisation on the server; COMPONENT-STATES states at 360/390/768/1280/1440 in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; any new shadcn component also on `/design-system` until 65 retires it.

## Verification
- S5 integration tests; visual review.
- Standard gates (spec.md §6): `pnpm check`; `pnpm test:e2e` with axe at 360/390/768/1280/1440 in light and dark and the keyboard path; once 02 has landed, also the WebKit and Firefox journey projects and the first-load JS budget; two-axis `/code-review` with no unresolved critical or high finding.

## Definition of done
- [x] Every acceptance criterion checked, with the test file or evidence linked under `## Comments`.
- [x] spec.md §6 definition of done met: checks and `/code-review` pass, the lane lands under D-021, STATUS and LANE-LOG are updated, the FR states are recorded, and the status is `done`.

## Comments
- **Built (Claude, 2026-11-15), lane `t63-share-media` (stacked on `t42-og-city-capability` for one COPY.md hunk):** migration 0044 `public_share_media` (the profile's rule of 0039 with the share use: approved, `allowed_uses` holds `share_assets`, alt text, holder and licence recorded, listing published, no erased value in the shown text), asked on every render; `lib/social/media.ts` reads the image's public derivative and draws it at most 800 px a side, never keeping a copy.
  - **Share images (ticket 45's route):** a post or story shows the shop's first share-allowed image (a logo before a photo) whose credit fits whole, in the plate's place, with its credit as given (or "© {holder}", as the profile credits it), and is sent `private, no-store` (ADR-0011 as accepted); without such an image the PNG is byte for byte as before and keeps its headers; the link size (the shop's link preview) carries no media.
  - **Spotlight (ticket 43's generator):** "Logo or photo (optional)" lists only the chosen shop's share-allowed images with their credit; one no longer allowed is refused ("media"), one whose credit would not fit is refused ("credit").
  - **Evidence:** `tests/integration/share-media.test.ts`: D23's case (an image allowed on the profile only never appears and changes no byte), a share-allowed image appears with no-store, a given credit is used, a takedown restores the plain image at the next render, a long credit, and `public_share_media` never returns a draft listing's image, one without a licence or one naming an erased detail; pgTAP allowlist; `SOCIAL_EVIDENCE=<dir>` writes the PNGs for the visual review.
  - **Review (two-axis, Claude, 2026-11-15):** 0 critical; 1 high fixed (the credit was cut to one uppercase line); 1 medium fixed (negative tests for the new public function); lows recorded: `media_shareable` repeats 0039's rule with one word changed; the credit fallback is written in two places; the card's error strings beside the element.
- **Done (Claude, 2026-11-15):** landed on main `297cbae5`, `332eace3`, `421bf20c` (LANE-LOG); every criterion above checked against the tests named here: `pnpm check` exit 0, `pnpm test:integration` 396 passed (share-media 4 after the review fixes), pgTAP PASS, `admin.spec.ts` (the social page at every width, light and dark, axe), `share-images.spec.ts`, `share-kit.spec.ts`, `share.spec.ts` passed on 2026-11-15. The spotlight's image field is a native select (shadcn `NativeSelect`), as the page's other fields.
