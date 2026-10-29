# Concept A — The Printed Atlas: screenshot review

**Status:** Gate A visual evidence. ILLUSTRATIVE CONCEPT · DEMO DATA. Every shop is a fictional `Demo …` fixture with a `.example` website and a city-level location. The basemap is an original drawing, not real geography and not map tiles.
**Prototype:** `docs/brand/prototypes/concept-a-printed-atlas.html` (single file; the only external resource is the Google Fonts stylesheet).
**Spec:** `docs/brand/CONCEPT-A-PRINTED-ATLAS.md`
**Captured:** 2026-10-29, Google Chrome (installed) driven by `playwright@1.56.1` CLI, light colour scheme unless noted.

## Preview

Open the HTML file in any current browser. With no parameters it shows the full comp board. Parameters:
- `?comp=home|explore|profile|states|ig` shows one comp at page level.
- `&state=map` switches the phone layout of Explore to the map + bottom sheet state.
- `&theme=dark|light` forces a theme; otherwise `prefers-color-scheme` is followed.

Fonts load from Google Fonts. Offline, the page falls back to system fonts, so the brand is not represented.

## Reproduce

Run the command from a directory outside the repo; `npx` needs network on first use:

```sh
npx -y playwright@1.56.1 screenshot --channel=chrome [--full-page] --viewport-size=W,H --wait-for-timeout=2500 \
  "file://$REPO/docs/brand/prototypes/concept-a-printed-atlas.html<query>" "$REPO/docs/brand/screenshots/concept-a/<name>.png"
```

Every PNG was verified for the PNG signature and IHDR dimensions after the final capture:

| File | Viewport | Query | Full page | Verified PNG |
|---|---|---|---|---|
| `home-1440.png` | 1440×900 | `?comp=home` | yes | 1440×2220 |
| `home-768.png` | 768×1024 | `?comp=home` | yes | 768×3169 |
| `home-390.png` | 390×844 | `?comp=home` | yes | 390×3663 |
| `home-360.png` | 360×780 | `?comp=home` | yes | 360×3867 |
| `explore-1440.png` | 1440×900 | `?comp=explore` | no | 1440×900 |
| `explore-1280.png` | 1280×800 | `?comp=explore` | no | 1280×800 |
| `explore-768.png` | 768×1024 | `?comp=explore` | no | 768×1024 |
| `explore-list-390.png` | 390×844 | `?comp=explore` | no | 390×844 |
| `explore-map-390.png` | 390×844 | `?comp=explore&state=map` | no | 390×844 |
| `explore-list-360.png` | 360×780 | `?comp=explore` | no | 360×780 |
| `explore-1440-dark.png` | 1440×900 | `?comp=explore&theme=dark` | no | 1440×900 |
| `profile-1440.png` | 1440×900 | `?comp=profile` | yes | 1440×2292 |
| `profile-390.png` | 390×844 | `?comp=profile` | yes | 390×4802 |
| `states-1440.png` | 1440×900 | `?comp=states` | yes | 1440×2949 |
| `ig-cover-1080x1350.png` | 1080×1350 | `?comp=ig` | no | **1080×1350** |

## Checks run

| Check | Method | Result |
|---|---|---|
| Token contrast | `node docs/brand/tools/contrast.mjs` | exit 0, "All required pairs pass." |
| Horizontal overflow | Scratch page (not committed): iframes the prototype per comp and width in headless Chrome (`--allow-file-access-from-files --dump-dom`), compares `scrollWidth` to the viewport | No page-level overflow for any comp at 360/390/768/1280/1440. The states button matrix scrolls inside its own labelled region below 1280px, by design. |
| Automated accessibility | Same harness, injecting axe-core 4.10.2 (cdnjs). Tags: wcag2a/aa, wcag21a/aa, wcag22aa, best-practice | **0 violations in 13 runs**: home/explore/profile/states at 1440; home/explore/explore-map/profile/states at 390; IG at 1080; explore and profile dark at 1440; home dark at 390 |

## Iterations (issue → fix)

1. The map popover hid result markers 02 and the cluster → the canonical fictional shop positions were re-laid out (shared by home, explore and IG), and the explore map zoom was set to .85.
2. The plate caption collided with the bottom-left crop mark → the caption now sits 44px below the frame.
3. The "Popular processes" chips orphaned one chip on a second row → the label now sits on its own line and the chips fit one row.
4. The trust band's top rule bled into the page gutters and "Read the methodology" floated centre → the rule moved to an inner element and the link is left-aligned.
5. The mobile map state collapsed to zero height (a percentage flex-basis in an indefinite column) → that state now uses a definite 100vh flex column, with the scale/note moved to the top-left and the view reframed so every marker clears the sheet and controls.
6. Mobile card actions stacked with large gaps (a long domain) → the website link shows as "Website" on phones; the full domain stays in desktop cards and on the profile.
7. The mobile hero plate clipped the cluster at its top edge → a phone-specific zoom (.5).
8. Profile at 360px overflowed by 15px (the share buttons are `nowrap`) → buttons wrap, the thumbnail is narrower and its subline is hidden on phones.
9. The states sheet had no side gutters (padding shorthand overrode `.wrap`) → fixed.
10. Headings had orphans at tablet width → `text-wrap: balance` on headings and `pretty` on paragraphs.
11. At 1280 the filter buttons wrapped by 2px → tighter button padding.
12. axe flagged:
    - the selected marker/index (ink on `#EC5037` = 4.48:1),
    - a heading-order skip (h1 → h3),
    - a missing h1 in map state,
    - a nested complementary landmark,
    - `aria-label` on a generic div.

    All fixed (see the deviation below for the marker).
13. A stray partial crop mark in the photo placeholder was removed. Crop marks were added around the profile masthead (≥1024px only), as the spec's motif budget allows.

## Deviation from the concept doc (resolved: CONCEPT-A §3/§7 corrected 2026-10-29)

Re-verified later with the committed harness `docs/brand/tools/axe-check.mjs`: 16 views, 0 violations. This replaces the earlier scratch iframe harness described above.

- **Selected marker / selected card index / current claim step.**
  - Doc §7 says `--vermillion` fill with an ink number. That pair is 4.48:1, which fails WCAG AA for text at marker sizes.
  - The prototype uses `--vermillion-ink` (#C2381F) fill with white numerals (5.41:1), keeping `#EC5037` for the pulse halo, the mark's point, the headline accent and the stripe.
  - Doc §3's note "marker numbers ≥ 14px bold count as large" is incorrect. WCAG large text is ≥ 24px, or ≥ 18.66px bold.

## Known limitations (honest)

- **Static comp, not the product.** Filters, search, clustering, zoom, the sheet detents, copy/share/download and the theme are non-functional or only toggled by tiny demo JS (chips and the List/Map control). Hover, focus and pressed states are rendered statically via classes in the states sheet.
- The basemap is illustrative. Production must use licensed tiles/style with the provider's real attribution. The attribution text here is a placeholder.
- In `profile-390.png` the sticky bottom action bar appears at the bottom of the *first* viewport (y≈770) on top of the "Capabilities reviewed" card. That is how Chrome full-page capture renders `position: sticky` (the layout viewport stays 844px). On a device it sticks to the screen bottom and content scrolls beneath it.
- The selected marker's pulse ring animates when reduced motion is not requested, so captures show an arbitrary frame of it.
- Fonts come from the Google Fonts CDN for preview only. Production must self-host (GDPR IP transfer) and embed TTF for the server image renderer.
- The share thumbnail on the profile is a CSS miniature, not a generated PNG. Real export (FR-018/040/041) is not prototyped.
- "Demo …" names carry fixture numbers that differ from list positions (e.g. list 02 = "Demo Copy Shop 07"). Markers use list position per the spec. Fixture names make that look odd; real names won't.

## Accessibility: checked vs not checked

- **Checked statically:**
  - axe-core rules (above).
  - Token contrast script.
  - Provision is always glyph + word, and evidence is always text.
  - Visible labels on inputs; `aria-pressed` on toggle chips; `aria-current` on the selected card and marker.
  - `role="status"` / `role="alert"` on live messages.
  - Visible `:focus-visible` ring (3px `--focus`, 2px offset), shown statically in the states sheet.
  - `prefers-reduced-motion` disables the pulse, spinner and skeleton animation.
  - No page overflow at 360px; mobile tap targets ≥ 44px for nav, filters, segmented control, card actions and map controls.
- **Not testable in a static comp:**
  - real keyboard traversal order and focus trapping/return in the filter sheet and menu;
  - screen-reader announcements (VoiceOver/TalkBack);
  - map keyboard interaction and marker ↔ card synchronisation;
  - live-region timing;
  - 200%/400% zoom reflow beyond the 360px proxy;
  - forced-colors / Windows High Contrast;
  - touch gestures (cooperative gestures, sheet detents).
