# Greek and Cyrillic fallback: the comparison for the owner's choice (geo ticket 07)

ADR-0012 §9 and the owner's ruling of 2026-11-29 (§9): a compatible fallback only where the brand faces lack the
letters, chosen after a visual comparison. **Nothing here is chosen yet.** Demo names.

## What the brand faces already cover

| Letters | Space Grotesk (headings) | IBM Plex Sans (text) | IBM Plex Mono (labels) |
|---|---|---|---|
| Greek | no | yes | no |
| Cyrillic | no | yes | yes |

So body text needs no fallback. The choice is for **headings (Greek and Cyrillic)** and **Greek in mono labels**.
Today those draw in the system's fonts (Arial for headings). Link previews already draw them in IBM Plex Sans.

## Screenshots

| Width | Light | Dark |
|---|---|---|
| 1440 | [1440-light.png](1440-light.png) | [1440-dark.png](1440-dark.png) |
| 1280 | [1280-light.png](1280-light.png) | [1280-dark.png](1280-dark.png) |
| 768 | [768-light.png](768-light.png) | [768-dark.png](768-dark.png) |
| 390 | [390-light.png](390-light.png) | [390-dark.png](390-dark.png) |
| 360 | [360-light.png](360-light.png) | [360-dark.png](360-dark.png) |

Columns (stacked on phones): today, A, B, C. Latin stays Space Grotesk in every column.

## Candidates

All three have every modern Greek and Cyrillic letter tested (including Ukrainian, Serbian and Macedonian ones).

| | Face | Licence and source | Files, size | Notes |
|---|---|---|---|---|
| A | IBM Plex Sans 500, 700 | SIL OFL 1.1, Reserved Font Name "Plex" (`app/fonts/OFL-ibm-plex.txt`); `@ibm/plex-sans` 1.1.0 split files, unmodified | 500 files already shipped; adds 700 Greek 8.5 kB, Cyrillic 20 kB | The brand's text face; weight matches Space Grotesk Bold; what link previews already show, so site and preview match; no new family or licence |
| B | Manrope | SIL OFL 1.1, © 2018 The Manrope Project Authors, https://github.com/googlefonts/manrope; Google Fonts v23 subsets | variable: Greek 9 kB, Cyrillic 14 kB | Closest in shape to Space Grotesk's round geometry, but its Bold reads clearly lighter beside it |
| C | Geologica | SIL OFL 1.1, © 2020 The Geologisk Project Authors, https://github.com/monokromskriftforlag/geologisk; Google Fonts v5 subsets | variable: Greek 11 kB, Cyrillic 16 kB | Strong and characterful; wider than the others, so long names wrap sooner |

**Recommendation: A.** The proposed code is on lane `geo-07-greek-cyrillic-fallback`, held until the owner chooses. If
B or C is chosen, only that lane's font files and `@font-face` rules change (plus the licence file, and static WOFF files
for the link previews).

## Reproduce

`node docs/review/evidence/geo-07-typeface/capture.mjs <folder>`, where the folder holds `IBMPlexSans-Bold-Greek.woff2`,
`IBMPlexSans-Bold-Cyrillic.woff2` (`@ibm/plex-sans` 1.1.0), `manrope-{greek,cyrillic}.woff2` and
`geologica-{greek,cyrillic}.woff2` (the `greek` and `cyrillic` subsets of Google Fonts' CSS for each family).
