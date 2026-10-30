# Shop profile — validation design review (Direction A)

**Pages:**
- `docs/brand/validation/profile/profile-claimed.html` (D01 Demo Print House 01)
- `docs/brand/validation/profile/profile-unclaimed.html` (D10 Demo Quick Print 10)

Layout lives in `pages.css`. Everything visual comes from `docs/brand/system/atlas.css`, `icons.svg` and `signatures.js`, linked relatively and not restyled. All content is ILLUSTRATIVE · DEMO DATA (fixtures from `docs/review/TEST-SEAMS.md` §2), with city-level locations, `.example` domains and no public contact data.

## Preview / reproduce

```sh
python3 -m http.server 8771 -d docs/brand        # external SVG sprite needs http, not file://
open http://localhost:8771/validation/profile/profile-claimed.html      # ?theme=dark supported
# screenshots: playwright-core + installed Chrome, scripted viewport/full-page captures
#   (runner in the session scratchpad: shoot.mjs; jobs = 10 profile captures below)
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node docs/brand/tools/axe-check.mjs \
  http://localhost:8771/validation/profile/profile-claimed.html http://localhost:8771/validation/profile/profile-unclaimed.html
```

## Checks (actually run, 2026-10-30)

| Check | Result |
|---|---|
| Screenshot runner (35 captures incl. claim pages; overflow measured + failed requests logged per capture) | exit 0: no horizontal overflow, no failed requests |
| PNG signature + IHDR dimensions (script) | all valid; sizes below |
| `axe-check.mjs`, both profiles × 16 views (1440/1080/390/360/768, light + `theme=dark`), axe-core 4.10.2 WCAG 2.0–2.2 A/AA + best-practice | **exit 0**: 32/32 ok, 0 violations, no overflow |

## Screenshots

| File | Viewport | Verified size |
|---|---|---|
| `profile-claimed-1440.png` | 1440×900, full page | 1440×2605 |
| `profile-claimed-1440-dark.png` | 1440×900, `?theme=dark` | 1440×900 |
| `profile-claimed-390-top.png` | 390×844 | 390×844 |
| `profile-claimed-390-plate.png` | 390×844, scrolled to the location plate | 390×844 |
| `profile-claimed-390-capabilities.png` | 390×844, scrolled to the capability sheet | 390×844 |
| `profile-claimed-390-share.png` | 390×844, scrolled to sharing | 390×844 |
| `profile-claimed-360-top.png` | 360×780 | 360×780 |
| `profile-unclaimed-1440.png` | 1440×900, full page | 1440×2764 |
| `profile-unclaimed-390-top.png` | 390×844 | 390×844 |
| `profile-unclaimed-390-claim.png` | 390×844, scrolled to the claim card | 390×844 |

## What the page proves (requirement → where)

- **FR-014:**
  - masthead: catalogue `No. 001`, name, location precision ("shown at city level; the exact address isn't public");
  - process pictograms (S9) for in-house work;
  - safe website link (`target=_blank`, `rel="noopener noreferrer"`, "opens in a new tab" text);
  - Share and Suggest a correction.
- **FR-052:** "Report a problem or request removal" is one link away in the masthead. The form is the second interaction.
- **FR-029:** two **separate** status signals: "Owner claimed · since 14 Aug 2026" and "Capabilities reviewed: 1 of 5 · latest editor check 03 Sep 2026". Unclaimed: "Not claimed yet" and "0 of 1 · not yet checked by an editor". Never merged, never a score.
- **FR-015, spec §6:** capability sheet with provision glyph + word and evidence labels with tooltips (COPY §6 wording; one shown open on desktop). "Not provided" for missing facts.
- **G-07 / FR-014:** city-level location plate: crop-mark frame (S2), grid refs (S4), plate caption (S3), dashed approximate area, **no pin**.
- **FR-016:** branded placeholder (contour field S6 seeded by the shop slug), never fake photography.
- **FR-018 / A-10:**
  - claimed: share panel previews the real link card (`screenshots/social/og-shop-1200x630.png`);
  - unclaimed: honest text-only public card (no logo; D10 has no social art).
- **PREPTA:** footer only, as "A project by PREPTA". Nothing in the profile's main content, by design.

## Iterations (render → fix)

1. The location plate showed a shrunken corner of the basemap. `<use>` of a `<symbol>` without width/height scales the whole symbol into the viewBox. Fixed with `width="1600" height="1100"` on `<use>`, plus a tighter crop on the ring road.
2. The statically open tooltip covered the section intro. It moved to the "Imported" row. On phones the static open state is hidden (it covered the row it explains); hover and focus still work.
3. The location line split into two flex columns on phones. Fixed by wrapping the text in one span.
4. 3px horizontal overflow at 390: crop marks sit 20px outside the frame but the phone margin is 16px. Fixed with 6px inline padding on the plate (phones only).
5. Specimen labels wrapped ("NOT / CONFIRMED"). Specimens are now content-width with a 92px minimum.
6. On the unclaimed page the owner claim card was last in the sidebar. It moved to the top. Its tooltip collided with the legend, so it was set to closed.
7. axe flagged two things, now fixed:
   - cobalt links on the sage `.notice` were 4.45:1 light / 4.35:1 dark; links inside notices are now ink;
   - the demo strip and phone action bar sat outside landmarks; they are now `aside` / a labelled `section`.
8. A single long `.notice` message wrapped under its icon. Fixed with a stacked variant.

## Candidates for atlas.css (page-scoped here, listed for the system owner)

- `.notice a { color: var(--ink) }`: **system bug.** The base link colour on the sage notice fails AA (4.45:1 light, 4.35:1 dark).
- `.notice--stacked`: one long message beside its icon. The base `.notice` wraps the text under the icon.
- Container for `.stepper`: its single-column `@container (max-width:520px)` rule never fires without a container ancestor. These pages set `container-type: inline-size` on `.side-card`.
- `.specimens` (in-house pictogram strip), `.tip` (evidence tooltip incl. `--below` and the phone rule), `.action-bar` (phone sticky actions), `.share-mini` (text-only share card), `.facts`, `.log`.

## Limitations (honest)

- Static validation design. Copy, share, download, tooltip-Esc and the menu are not wired, except the menu toggle. The "Download" links point at existing PNGs.
- The location plate is the shared fictional basemap, not real geography and not a tile renderer.
- No live map on the profile (by design: a city-level plate, no pin).
- Keyboard traversal, screen-reader output, forced-colours mode and 200% zoom were not tested beyond axe.
- The claimed page's share thumbnail is the social fork's real OG render. There is no share art for D10, hence the text-only card.

## Self-evaluation

| Criterion | Assessment |
|---|---|
| Originality | The plate masthead, catalogue number and pictogram specimens read as a printed atlas entry. Nothing looks like a directory template. |
| Consistency | 100% system components; page CSS is layout only. Labels match spec §6 / COPY §6 exactly. |
| Readability | Clear hierarchy: name → place → what's done in-house → actions. The evidence table stacks cleanly on phones. |
| Accessibility | axe 0 in 32 views, light and dark. Provision is always glyph + word. Tooltips have focusable triggers. 44px targets on phones. |
| Memorability | The approximate-area plate and specimen strip are distinctive. They're recognisable without the logo. |
| Print-industry relevance | Separates in-house, outsourced and not confirmed; evidence and date per capability; process vs finishing groups. This is what a production manager checks first. |
| Owner pride (owner requirement) | The claimed profile looks like a well-set specimen page with a share-ready card. The unclaimed page stays respectful and complete, not empty. |
