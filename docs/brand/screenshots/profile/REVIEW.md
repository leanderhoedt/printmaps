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
| `profile-claimed-1440.png` | 1440×900, full page | 1440×2589 |
| `profile-claimed-1440-dark.png` | 1440×900, `?theme=dark` | 1440×900 |
| `profile-claimed-390-top.png` | 390×844 | 390×844 |
| `profile-claimed-390-plate.png` | 390×844, scrolled to the plate (exact pin) | 390×844 |
| `profile-claimed-390-capabilities.png` | 390×844, scrolled to the capability sheet | 390×844 |
| `profile-claimed-390-share.png` | 390×844, scrolled to sharing | 390×844 |
| `profile-claimed-360-top.png` | 360×780 | 360×780 |
| `profile-unclaimed-1440.png` | 1440×900, full page | 1440×2701 |
| `profile-unclaimed-390-top.png` | 390×844 | 390×844 |
| `profile-unclaimed-390-claim.png` | 390×844, scrolled to the claim card | 390×844 |
| `gone-404-1440.png` / `gone-404-390.png` | 1440×900 / 390×844 | 1440×900 / 390×844 |
| `gone-410-1440.png` / `gone-410-390.png` | 1440×900 / 390×844 | 1440×900 / 390×844 |

## What the pages prove (requirement → where)

- **FR-014 location precision** (COMPONENT-STATES §3/§4):
  - **D01 `exact`:** the plate shows a pin (selected marker 01) at a synthetic demo position. It is labelled "Demo position · synthetic point", and the caption says it is not a real address. No city-level wording.
  - **D10 `city`:** a dashed-outline approximate marker at the place centroid, a faint dashed approximate-area circle and no pin. The copy reads "Shown at city level. The exact address isn't public." (COPY §7). The earlier unsupported sentence about imported records was removed.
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
- `.marker-approx` (the approximate marker from COMPONENT-STATES §3; atlas has no class for it yet) and `.plate-pin` / `.plate-approx` placement.
- `.specimens`, `.tip` (+ 44px phone hit area), `.action-bar`, `.share-mini`, `.facts`, `.log`, `.gone-panel`.

## Limitations (honest)

- Static validation designs. Copy, share, download and the tooltip Esc key are not wired; only the menu toggle works.
- The plate uses the shared fictional basemap, not real geography or tiles. Pins sit at synthetic demo positions.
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
