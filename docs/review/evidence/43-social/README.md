# Ticket 43: social templates (evidence)

Rendered on 2026-11-07 by `tests/integration/social.test.ts` with `SOCIAL_EVIDENCE` set, from the local demo fixtures (demo mode: the stamp and "Counts from demo fixtures"). Each file is the PNG the editor downloads from `/admin/social`, at its exact size:

| File | Template | Size |
|---|---|---|
| `printMap-post.png` | The Print Map, Ghent | 1080 × 1350 |
| `printMap-story.png` | The Print Map as a story or Reel cover (250px safe areas) | 1080 × 1920 |
| `printMap-link.png` | The Print Map as a link card | 1200 × 630 |
| `finishing-post.png` | Finishing Finder: Foil, all places | 1080 × 1350 |
| `spotlight-post.png` | Shop spotlight: Demo Print House 01 | 1080 × 1350 |

Compared with the approved designs (D-025, `docs/brand/screenshots/social/`): the same series line, stamp, headline sizes, counts, evidence labels and signature. One deliberate difference: the designs' OpenStreetMap street plate is a stylised plate (a paper sheet, a lettered grid and the shops' public positions; a dashed marker for a city-level shop), because map data and tiles wait on the owner's decision (ticket 22), as for the link previews (ADR-0009).
