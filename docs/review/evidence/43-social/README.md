# Ticket 43: social templates (evidence)

Rendered on 2026-11-07 by `tests/integration/social.test.ts` with `SOCIAL_EVIDENCE` set, from the local demo fixtures (demo mode: the stamp, "demo shops mapped", "Counts from demo fixtures"). Each file is the PNG an editor downloads from `/admin/social`, at its exact size; the `-headline` files carry the longest headline allowed (55 characters here), to show that it keeps to two lines and never pushes the layout off the sheet.

| Files | Template | Size |
|---|---|---|
| `printMap-post*.png` | The Print Map, Ghent | 1080 × 1350 |
| `printMap-story*.png` | The Print Map as a story or Reel cover (250px safe areas) | 1080 × 1920 |
| `printMap-link*.png` | The Print Map as a link card | 1200 × 630 |
| `finishing-post*.png` | Finishing Finder: Foil, all places (at most 3 shops, with "{shown} of {n}" when there are more) | 1080 × 1350 |
| `spotlight-post*.png` | Shop spotlight: Demo Print House 01 (with the shop's permission confirmed) | 1080 × 1350 |

**Deviations from the approved designs (D-025, `docs/brand/screenshots/social/`), each deliberate:**

- **Plate.** The designs' OpenStreetMap street plate is a stylised plate (a paper sheet, a lettered grid and the shops' public positions; a dashed marker for a city-level shop): map data and tiles wait on the owner's decision (ticket 22), as for the link previews (ADR-0009).
- **Counts wording.** "{n} shops mapped" follows COPY §10 (the design shows "listed"). The in-house line reads "{m} report {process} in-house", not COPY §10's "print", because the count includes capabilities that are imported or owner reported, not checked (Claude's draft; the owner may choose).
- **Finishing Finder.** COPY §10 says "Shops that report it in-house"; the approved design lists in-house and outsourced shops under "Shops that report it", each with its provision and evidence label, and the templates follow the design. The rows are not numbered (the plate's markers are not, so numbers would read as ranks), and the line under them is "Each label says where it comes from. Not a quality guarantee." (the labels include editor checked and imported, not only "as reported").
- **Spotlight.** The place only under the series line, no catalogue number (the D-025 re-review); its foot says "From the published listing, {date}", as it carries no counts.
- **Disclosures.** The stamp, the counts line, the plate caption and the dashed-marker note are 26px on the 1080-wide sheets (D-025's minimum); the link card keeps the link previews' 18px.

- **Re-rendered 2026-11-18** (`SOCIAL_EVIDENCE=docs/review/evidence/43-social pnpm exec vitest run --config vitest.integration.config.mts tests/integration/social.test.ts`, exit 0): the signature's wordmark is Space Grotesk 700, as in the approved social design (owner, ticket 42 decisions). Checked by eye: no overflow or clipping in the signature. The Finishing Finder's definition (Foil's is longer than four lines) now ends in an ellipsis (`lineClamp`) instead of stopping mid-sentence without one; ticket 43's four-line box is unchanged.
