# Shop profile + public "gone" pages — validation design review (Direction A)

**Pages** (in `docs/brand/validation/profile/`):
- `profile-claimed.html`: D01 Demo Print House 01, `location_precision=exact`.
- `profile-unclaimed.html`: D10 Demo Quick Print 10, `location_precision=city`.
- `gone.html?type=404|410`: FR-019 public pages that never name a listing.

Layout lives in `pages.css`. Everything visual comes from `docs/brand/system/atlas.css`, `icons.svg` and `signatures.js`, linked relatively and not restyled. All content is ILLUSTRATIVE · DEMO DATA (fixtures from `docs/review/TEST-SEAMS.md` §2), with `.example` domains and no public contact data.

## Preview / reproduce

```sh
python3 -m http.server 8771 -d docs/brand        # the external SVG sprite needs http, not file://
open http://localhost:8771/validation/profile/profile-claimed.html      # ?theme=dark supported
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node docs/brand/tools/axe-check.mjs \
  http://localhost:8771/validation/profile/profile-claimed.html …   # 7 views per page: 1440/1280/768/390/360 light + 1440/390 dark
```

## Checks (actually run, 2026-10-30, after the fix pass)

| Check | Result |
|---|---|
| Screenshot runner (39 captures across profile + claim; overflow and failed requests logged per capture) | exit 0: 39/39 ok, no horizontal overflow, no failed requests |
| PNG signature + IHDR dimensions (script) | all valid; sizes below |
| `axe-check.mjs` over http, 14 pages (2 profiles, gone 404/410, 10 claim states) × 7 views = 98 | **exit 0: 98/98 views ok, 0 violations, no overflow** |

## Screenshots

| File | Viewport | Verified size |
|---|---|---|
| `profile-claimed-1440.png` | 1440×900, full page | 1440×2813 |
| `profile-claimed-1440-dark.png` | 1440×900, `?theme=dark` | 1440×900 |
| `profile-claimed-390-top.png` | 390×844 | 390×844 |
| `profile-claimed-390-plate.png` | 390×844, scrolled to the plate (exact pin) | 390×844 |
| `profile-claimed-390-capabilities.png` | 390×844, scrolled to the capability sheet | 390×844 |
| `profile-claimed-390-share.png` | 390×844, scrolled to sharing | 390×844 |
| `profile-claimed-360-top.png` | 360×780 | 360×780 |
| `profile-unclaimed-1440.png` | 1440×900, full page | 1440×3074 |
| `profile-unclaimed-390-top.png` | 390×844 | 390×844 |
| `profile-unclaimed-390-claim.png` | 390×844, scrolled to the claim card | 390×844 |
| `gone-404-1440.png` / `gone-404-390.png` | 1440×900 / 390×844 | 1440×900 / 390×844 |
| `gone-410-1440.png` / `gone-410-390.png` | 1440×900 / 390×844 | 1440×900 / 390×844 |

## What the pages prove (requirement → where)

- **FR-014 location precision** (COMPONENT-STATES §3/§4):
  - **D01 `exact`:** the plate shows a pin (selected marker 01) at its synthetic demo position (3.708, 51.068). It is labelled "Demo position · synthetic point", and the caption says it is not a real address. No city-level wording.
  - **D10 `city`:** the system `.marker--approx` (dashed label) at the Ghent reference point (3.725, 51.054), with **no area circle** (ADR-0005 revised) and no pin. The copy reads "Shown at city level. The exact address isn't public." (COPY §7). The earlier unsupported sentence about imported records was removed.
- **FR-014 masthead:** catalogue number, name, in-house pictograms (S9), a safe website link (`target=_blank`, `rel="noopener noreferrer"`, "opens in a new tab" text), Share, Suggest a correction.
- **FR-052:** "Report a problem or request removal" is one link away. The form is the second interaction.
- **FR-029:** two separate status signals: "Owner claimed · since 14 Aug 2026" and "Capabilities reviewed: 1 of 5 · 03 Sep 2026". Unclaimed: "Not claimed yet" and "0 of 1". Never a score.
- **FR-015 / spec §6:** capability sheet with provision glyph + word and evidence labels with tooltips (COPY §6). "Not provided" rows.
- **Unclaimed CTA** (spec §6 / COPY §7): "Own this shop? Claim it." plus "Free, and reviewed by an editor." It appears in the status signal, the claim card and the phone action bar ("Claim it").
- **FR-019:**
  - `gone.html?type=404` is the generic "This page isn't available" page (no shop name; search + Explore). It is the same page for suppressed, never-published and unknown URLs.
  - `?type=410` reads "This listing is no longer listed" (no name; Explore).
  - Both are `noindex`.

## Where PREPTA appears (accurate)

- **Profile main content:** no PREPTA statement. The "You never need PREPTA to be listed" lines were removed from the unclaimed profile (status signal and claim card).
- **Footer:** the COPY §2 long attribution, used verbatim on every page: "Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation." It is a proposal (D-027), used consistently. The footer fine print also explains when "PREPTA" becomes a link.
- **Header (phone menu only):** "A project by PREPTA" under the menu items (system chrome).
- **Share-card artwork previews:** the claimed profile shows the real `og-shop` PNG, and the unclaimed profile a text-only card. Both carry the small "A project by PREPTA" that DESIGN-TOKENS §7 requires on every artboard. It is part of the asset, not profile copy.

## Fix pass (2026-10-30) and earlier iterations

Fix pass:
- Removed the PREPTA lines from the profile main content.
- Applied the COPY §7 CTA and the COPY §2 footer.
- D01 → exact pin; D10 → approximate marker with COPY wording; removed the unsupported policy sentence.
- Readable text is ≥ 12px everywhere: the 11px specimen, share-card and diff labels were raised.
- Phone hit areas ≥ 44px: tooltip buttons get a 44px pseudo-element hit area, and `.btn--sm` is 44px tall on phones.
- Added the FR-019 gone pages. The 404 search label uses the approved fallback ("city, postal code or shop name") because the AM-16 parser is pending.

Earlier iterations:
1. Basemap symbol rendered shrunken (`<use>` without width/height).
2. Static tooltip collided with the section intro; on phones the open state is now hover/focus only.
3. Location line split into flex columns.
4. 3px phone overflow from crop marks.
5. Specimen label wrapping.
6. Claim card moved to the top of the sidebar.
7. axe: notice-link contrast and landmarks.
8. Stacked notice variant.

## Candidates for atlas.css (page-scoped here)

- **System bug:** `.notice a { color: var(--ink) }`. Cobalt links on the sage notice are 4.45:1 light, 4.35:1 dark, which fails AA.
- `.notice--stacked`.
- A container ancestor for `.stepper`: its `@container (max-width: 520px)` rule needs one.
- `.plate-pin` / `.plate-approx` placement. The approximate marker is now atlas's own `.marker--approx`, used directly.
- `.specimens`, `.tip` (+ 44px phone hit area), `.action-bar`, `.share-mini`, `.facts`, `.log`, `.gone-panel`.

## Limitations (honest)

- Static validation designs. Copy, share, download and the tooltip Esc key are not wired; only the menu toggle works.
- The plate is the **referenced** OSM-derived Ghent street plate (`../landing/data/plate-ghent.svg`, ODbL, a 2026-10-30 snapshot); no copy lives in these pages. Pins sit at synthetic demo positions.
  - Without JS it renders as `<img>` (light map tokens, labels at native size).
  - With JS the same file is fetched and inlined at runtime, so dark tokens apply and `.pg-labels` hide below 650px (labels ≥ 12px only at ≥ 650px, per the plate README).
- The tooltip shown open on desktop covers the row above it, as a real tooltip would.
- Keyboard traversal, screen readers, forced colours and 200% zoom were not tested beyond axe.

## Self-evaluation

| Criterion | Assessment |
|---|---|
| Originality | The plate masthead, catalogue number and specimen pictograms read as a printed atlas entry, not a directory template |
| Consistency | System components only. Labels and CTAs match spec §6 / COPY §6–7 verbatim. One footer string everywhere. |
| Readability | name → place → in-house work → actions; the table stacks cleanly on phones; ≥ 12px text |
| Accessibility | axe 0 violations in 98 views (light + dark). Provision is always glyph + word. Focusable tooltip triggers with 44px phone hit areas. |
| Memorability | Exact pin vs dashed approximate marker is a clear, ownable visual language for precision |
| Print-industry relevance | In-house vs outsourced vs not confirmed, evidence + date per capability, process vs finishing |
| Owner pride | The claimed profile looks like a well-set specimen page with a real share card. The unclaimed page is complete and respectful. |

## D-025 P1 round (2026-10-30)

**Done:**
- **D10 (city-level):** the approximate-area circle is removed (ADR-0005 revised: "There is no area circle"). Only the dashed marker remains, at the Ghent reference point. Badge "City-level · no exact location", copy "Shown at city level. The exact address isn't public."
- No distance is shown on these pages. If one is added, it must read "≈ X km · approximate (city-level location)" for city-level listings.
- D01 keeps its exact pin.

**Dependency swap (done 2026-10-30, after both files landed):**
1. **Street plate:** both profiles reference `../landing/data/plate-ghent.svg` (720 × 693.7, Web Mercator, frame 3.630–3.810 E / 51.003–51.112 N) as `<img class="plate-img">` and upgrade it at runtime to an inline render of the same file.
   - Pins are placed with the README transform: `x = (lon − 3.630)/0.180 × 720`, `y = (mercY(51.112) − mercY(lat))/(mercY(51.112) − mercY(51.003)) × 693.7`.
     - D01 at 43.33% / 40.40%.
     - D10 reference point at 52.78% / 53.24%.
   - The frame uses the plate's aspect ratio, so the percentages map 1:1.
   - The masthead is now two equal columns, so the plate is ≥ 650px at 1440 and its neighbourhood labels read ≥ 12px.
   - Attribution: "© OpenStreetMap contributors", linked to https://www.openstreetmap.org/copyright, in `.map-attribution`. The plate's unlinked corner credit is hidden when inlined.
   - Caption: "Ghent street plate: OpenStreetMap-derived extract (ODbL), demo positions."
   - The inline `#demo-basemap` symbol was deleted.
   - Accessibility: `role="img"` + `aria-label` sit on the inner `.plate-art` (plate + marker). The badge and the linked credit stay outside it, so the link is not nested in an image.
2. **Share PNGs:**
   - Claimed profile: `share-d01-4x5-1080x1350.png` (share image) + `og-shop-1200x630.png` (link preview). Download links go to `share-d01-4x5…` and `share-d01-story-1080x1920.png`.
   - Unclaimed profile: `share-d10-4x5-1080x1350.png`, with downloads `share-d10-4x5…` / `share-d10-story…`. No link preview is shown, because no D10 OG card exists.
   - The share-mini stand-ins and their CSS were deleted.
   - **Flag for the social builder:** `share-d10-4x5` still draws a dashed "CITY-LEVEL AREA" circle, which ADR-0005 (revised) removes. Not my file.

**Re-shoot command (same job approach):**
```sh
python3 -m http.server 8771 -d docs/brand &      # sprite + plate need http
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node <scratch>/pc/shoot.mjs <scratch>/pc/jobs-all2.json   # 39 captures, logs overflow + failed requests
PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8771/validation/profile/profile-claimed.html …   # 14 pages × 7 views
```
`shoot.mjs` is a small playwright-core runner. Each job is `{url, out, w, h, full?, scrollTo?}`. It waits for fonts, takes a viewport or full-page capture, and fails on overflow or a failed request.
Results after the swap:
- Re-shoot: **exit 0, 39/39 ok**.
- axe, first run: **exit 1, 84/98 ok**. All 14 failures were `nested-interactive [serious]` on `.atlas-map` (2 profiles × 7 views), because the OSM credit link sat inside the `role="img"` map.
- Fix: `role="img"` and its `aria-label` moved to an inner `.plate-art` (plate + marker). The badge and the linked credit are siblings outside it.
- After the fix: re-shoot **exit 0, 39/39 ok** (same dimensions); axe **exit 0, 98/98 views ok, 0 violations, no overflow**. Plate crops (1440 light/dark) show the D01 pin, the D10 dashed marker, the badge and the linked credit.
