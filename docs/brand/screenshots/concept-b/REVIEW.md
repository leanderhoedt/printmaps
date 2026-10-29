# Concept B — Workshop Index · screenshot review

**Prototype:** `docs/brand/prototypes/concept-b-workshop-index.html`. It is a single file: inline CSS, SVG and about 15 lines of JS. Its only external resource is the Google Fonts stylesheet (Archivo variable, Martian Mono).
**Status:** ILLUSTRATIVE CONCEPT · DEMO DATA. All shops are fictional `Demo …` fixtures, and nothing here is a real directory.
**Rendered with:** installed Google Chrome via Playwright CLI 1.56.1, on 2026-10-29.

## Reproduce

Views: `?comp=home|explore|profile|states|ig` (no param = stacked board), `&theme=dark`, `&state=map` (phone map + sheet).

```sh
cd <any scratch dir>   # keeps npx output out of the repo
F="file://$PWD_TO_REPO/docs/brand/prototypes/concept-b-workshop-index.html"
O="$PWD_TO_REPO/docs/brand/screenshots/concept-b"
pw(){ npx -y playwright@1.56.1 screenshot --channel=chrome "$@" --wait-for-timeout=2500; }
pw --full-page --viewport-size=1440,900  "$F?comp=home"               "$O/home-1440.png"
pw --full-page --viewport-size=768,1024  "$F?comp=home"               "$O/home-768.png"
pw --full-page --viewport-size=390,844   "$F?comp=home"               "$O/home-390.png"
pw --full-page --viewport-size=360,780   "$F?comp=home"               "$O/home-360.png"
pw             --viewport-size=1440,900  "$F?comp=explore"            "$O/explore-1440.png"
pw             --viewport-size=1280,800  "$F?comp=explore"            "$O/explore-1280.png"
pw             --viewport-size=768,1024  "$F?comp=explore"            "$O/explore-768.png"
pw             --viewport-size=390,844   "$F?comp=explore"            "$O/explore-list-390.png"
pw             --viewport-size=390,844   "$F?comp=explore&state=map"  "$O/explore-map-390.png"
pw             --viewport-size=360,780   "$F?comp=explore"            "$O/explore-list-360.png"
pw --full-page --viewport-size=1440,900  "$F?comp=profile"            "$O/profile-1440.png"
pw --full-page --viewport-size=390,844   "$F?comp=profile"            "$O/profile-390.png"
pw --full-page --viewport-size=1440,900  "$F?comp=states"             "$O/states-1440.png"
pw             --viewport-size=1080,1350 "$F?comp=ig"                 "$O/ig-cover-1080x1350.png"
pw             --viewport-size=1440,900  "$F?comp=explore&theme=dark" "$O/explore-1440-dark.png"
```

To preview without tooling, open the HTML file in any current browser. It needs network access for the fonts.

## Screenshots (PNG signature and IHDR size verified with a Python check)

| File | Viewport | Verified size |
|---|---|---|
| `home-1440.png` | 1440×900, full page | 1440×2259 |
| `home-768.png` | 768×1024, full page | 768×3219 |
| `home-390.png` | 390×844, full page | 390×3251 |
| `home-360.png` | 360×780, full page | 360×3397 |
| `explore-1440.png` | 1440×900 | 1440×900 |
| `explore-1280.png` | 1280×800 | 1280×800 |
| `explore-768.png` | 768×1024 | 768×1024 |
| `explore-list-390.png` | 390×844 | 390×844 |
| `explore-map-390.png` | 390×844, `state=map` | 390×844 |
| `explore-list-360.png` | 360×780 | 360×780 |
| `profile-1440.png` | 1440×900, full page | 1440×2670 |
| `profile-390.png` | 390×844, full page | 390×4765 |
| `states-1440.png` | 1440×900, full page | 1440×2809 |
| `ig-cover-1080x1350.png` | 1080×1350 | **1080×1350** (exact) |
| `explore-1440-dark.png` | 1440×900, `theme=dark` | 1440×900 |

## Automated checks

| Check | Result |
|---|---|
| PNG signature + IHDR size (Python) | 15/15 valid. Instagram cover exactly 1080×1350. |
| Horizontal overflow (Playwright, `scrollWidth`) | none: home, explore, profile and states at 1440, 1280, 768, 390 and 360 |
| Token contrast (`node docs/brand/tools/contrast.mjs`) | exit 0 |
| **Axe parity** (axe-core 4.10.2, tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`; installed Chrome via playwright-core; same 13 cases as Concept A) | **0 violations in 13 runs.** Concept A also 0. |

The axe cases are home, explore, profile and states at 1440×900 and 390×844; explore with `state=map` at 390; ig at 1080×1350; and dark theme for explore@1440, profile@1440 and home@390. The harness lives in the session scratchpad (`pw/axe-both.mjs`), not the repo.

## Iterations (issue in render → fix)

1. Condensed heavy caps closed up word spaces ("PRINT SHOPATLAS"). Fix: `word-spacing: .16em` on every condensed display style.
2. The "ADDRESS." highlight box stretched across the column because `.h-xl span` also matched the nested span. Fix: child combinator.
3. Index-sheet names wrapped to two lines, and the quick-key links were underlined and orphaned. Fix: `nowrap` row headers, no underline on keys, and the quick-keys label on its own line.
4. The Explore filter panel was about 380px tall and starved the list. Fixes:
   - The in-house switch moved beside the Process label (it qualifies capability filters).
   - Four process keys plus "+5 more".
   - Sort moved into the result-count block.
5. The map popover covered a marker and wrapped its codes. Fix: marker moved; popover rebuilt as code / name / provision rows; map labels moved inside the visible crop.
6. List numbers were list positions, so "02" pointed at *Demo Copy Shop 07*. Fix: switched to **stable entry numbers** shared by ticket, marker and profile ("Entry 01"). The list now reads 01 · 07 · 09 · 03 · 10 in relevance order, with screen-reader text "Result n of 5".
7. Instagram cover fixes:
   - GHENT overran the frame, and the maker credit and watermark were pushed off the artboard. Fix: type resized; the data band set as two deliberate lines; the CTA on one line.
   - The basemap `<use>` inside the cropped viewBox drew at the wrong scale. Fix: explicit `width`/`height`.
   - Map colours were pinned on the artboard so the export does not change with theme.
8. Phone pages rendered 412px wide at 390, because 12-column grids with 32–36px gaps cannot shrink. Fixes:
   - All page grids collapse to one column below 1024px.
   - Added `min-width: 0` to the filter row.
   - An inline `aspect-ratio` was forcing the state-sheet photo slot wider than its column; removed.
9. Phone map: the selected marker was hidden under the bottom sheet. Fix: the canvas shifts up, emulating map padding. Attribution moved clear of the zoom keys.
10. Tablet map: the popover was clipped, readout and Follow overlapped, and the caption ran to five lines. Fix: popover below the marker, readout hidden, canvas centred on the result set.
11. ISO dates broke at their hyphens (`2026-/09-03`). Fix: dates wrapped in `<time>` with `nowrap`.
12. Phone profile: the sticky action bar overlapped the status signals in the full-page capture. Fix: the bar now sits in flow after the masthead (still sticky). A tag-balance check then found an unclosed `div`, which was fixed.
13. Skip links peeked above frames in the board view. Fix: visually hidden until focused.
14. Dark mode: the select chevron was invisible and the selected-marker ticks were dark on dark. Fix: theme tokens `--chev` and `--tick`.
15. Mono labels were mixed case. Fix: all label styles uppercase.
16. A `<time>` element became a flex item and split the tooltip toast into three columns. Fix: text wrapped in a span.
17. **Axe parity pass.** The first run found 24 violation types against 0 for Concept A. All fixed with no visual change except one state-sheet swatch:
    - `landmark-main-is-top-level` and `landmark-complementary-is-top-level`:
      - comp wrappers are plain `div`s, not named regions;
      - the rail is `nav aria-label="Site"`;
      - the phone top bar and header row share one `<header>` (banner);
      - the profile side column is a `div`;
      - the state-sheet heading block is a `div`;
      - the prototype strip is a top-level `aside aria-label="Prototype notice"`.
    - `region` on skip links: placeholder `href="#"` links counted as page links. They now use named fragments (`#todo-…`), and comp mode removes the other hidden comps so each view models exactly one page.
    - `page-has-heading-one` at 390: visually hidden `h1` added to Explore.
    - `empty-table-header`: visually hidden "Button variant".
    - `color-contrast`: the "outside filter" marker example was 35% opacity. It is now a dashed steel outline (4.77:1), matching B's not-confirmed idiom. **Only `states-1440.png` changed pixels.** The other 14 were re-rendered and compared by decoded pixel hash, and are identical.

## Remaining known limitations (honest)

- **Not a working map.** The basemap is a fictional SVG. Markers are absolutely positioned buttons; there is no pan or zoom. Only the phone LIST | MAP toggle is interactive.
- **Not drawn:**
  - the filter sheet ("Filters (2)"), the "+5 more" menu, and the site menu;
  - the claim and owner screens;
  - story and OG formats.
- **States are static.** Hover, focus and pressed in the state sheet are static class renderings. Real `:hover`/`:focus-visible` styles exist but are not captured.
- **Prototype-only finishing codes.** `BIND`, `FOIL` and `DIE` are not in the concept doc's code set, which only defines process codes.
- **The tablet map centres on the result set**, so at 768px the crosshair does not sit on the selected shop.
- **The phone home preview zooms the basemap 1.5×** to avoid marker overlap. Production would cluster instead.
- **Board view has several pages in one document,** so banner and footer landmarks repeat there. `role="main"` and single-page pruning happen only in `?comp=` mode, which is what axe audits, the same as for Concept A.
- **Fonts come from the Google Fonts CDN** in this preview. Production must self-host.

## Accessibility notes

**Checked statically:**
- Landmarks per page: one banner `header` (phone top bar + header row), rail `nav` ("Site"), primary nav, `main` (comp mode), `footer`, plus a top-level `aside` for the prototype notice.
- One `h1` per page and a logical heading order. Visible input labels.
- Correct use of `button` vs `a`:
  - `aria-pressed` on filter keys and markers;
  - `role="switch"` + `aria-checked` on toggles;
  - `aria-current` on the selected ticket and nav.
- `role="status"` on the result count.
- Skip links. External links have `rel="noopener noreferrer"` plus "opens in a new tab" text.
- The double focus ring is visible on white, yellow and carbon.
- `prefers-reduced-motion` stops the only animation (the loading bars).
- Contrast: `node docs/brand/tools/contrast.mjs` exits 0.
- **Yellow discipline holds:**
  - every yellow shape on a light background has a carbon edge;
  - the approximate-area circle is dashed carbon;
  - yellow is never used as text on white.
- Provision is always box style **plus** a word. Codes are always next to full names.
- Touch targets are ≥ 40px on desktop and ≥ 44px on phone.
- Long Dutch labels (ZEEFDRUKKERIJ, GROOTFORMAATDRUK) wrap with hyphenation in a narrow column.

**Not testable in a static comp:**
- keyboard flow through sheets and dialogs, and focus trapping or return;
- live-region announcements and screen-reader output;
- map keyboard navigation;
- 200% zoom and reflow beyond the widths shot;
- forced-colours mode.

Screen-reader checks (VoiceOver/TalkBack) belong to the implementation phase. Automated axe results are above (0 violations), re-verified with the committed `docs/brand/tools/axe-check.mjs`.

## Brand-director notes from the actual renders

- **Strongest:**
  - The Instagram cover is instantly recognisable in a feed.
  - The ticket list is dense but scannable; the codes plus provision words read like a production sheet.
  - The vertical rail wordmark is distinctive.
- **Risk visible in the renders:** the Instagram cover and the hero's yellow "ADDRESS." block lean strongly toward a **Yellow Pages / Gouden Gids** look (yellow, black condensed type, a directory). That is the paid-listing association the spec wants to avoid. The UI screens, which are mostly white and carbon with yellow used only for "selected", carry far less of it.
- Compared with a casual browse, B asks more of designers and buyers (codes, uppercase, density). It suits trade and production users best.
