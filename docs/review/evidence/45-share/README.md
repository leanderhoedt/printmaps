# Ticket 45: shop share images (evidence)

Rendered on 2026-11-08 by `tests/integration/share-images.test.ts` with `SOCIAL_EVIDENCE` set, from the local demo fixtures (demo mode: the stamp). Each is the PNG a visitor downloads from a profile's "Download share image (PNG)": a post (1080 × 1350) and a story (1080 × 1920, the top 250px in the band and the bottom 250px clear for Instagram's interface, with free space above the foot for a link sticker). The third size, 1200 × 630, is the shop's link preview (ticket 29, `docs/review/evidence/29-og-images/`).

| File | Shop | Shows |
|---|---|---|
| `demo-print-house-01-post.png`, `-story.png` | D01, exact | three capabilities with provision and evidence label, its published point |
| `demo-quick-print-10-post.png`, `-story.png` | D10, city-level | "Ghent · exact location not public", its only capability "Not confirmed", the dashed marker at Ghent's reference point |

Compared with the approved share designs (D-025, `docs/brand/screenshots/social/share-*`): the same band, hero, place line, capability rows, foot and stamp. One deliberate difference: the plate is the stylised one (a lettered grid with the shop's public position) instead of an OpenStreetMap street plate, until the owner decides on map data and tiles (ticket 22), as for the link previews (ADR-0009) and the editor templates (ticket 43). The ticket's open decision stays as its default: images are offered for every published listing, with truthful labels ("Not confirmed" said as such, known provisions first).
