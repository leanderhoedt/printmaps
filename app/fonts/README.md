# Bundled fonts (SIL Open Font License 1.1)

Loaded with `next/font/local` in `app/layout.tsx`, so `next build` needs no network (ticket 02, ADR-0006 choice 11). DESIGN-TOKENS §3 names the families.

**Coverage (geo ticket 07):** Latin-1 in the three `next/font` faces (`layout.tsx`), and every other European letter in more faces of the same families (`../fonts.css`, `unicode-range`, downloaded only when a page shows one):

| Letters | Space Grotesk (display) | IBM Plex Sans (text) | IBM Plex Mono (labels) |
|---|---|---|---|
| Extended Latin (Polish, Czech, Romanian, Croatian, Hungarian, Maltese …) | yes | yes | yes |
| Greek | IBM Plex Sans | yes | IBM Plex Sans |
| Cyrillic | IBM Plex Sans | yes | yes |

Where a brand face lacks the letters, the text face draws them: the fallback chosen after the visual comparison (ADR-0012 §9, `docs/review/evidence/geo-07-typeface/`), as the families `scriptsDisplay` and `scriptsMono` in `fonts.css`. Link previews already draw them in Plex Sans (400 and 600).

| Files | Family | Source |
|---|---|---|
| `space-grotesk-latin-wght.woff2` | Space Grotesk, variable weight (500 and 700 used) | Google Fonts latin subset, v22 |
| `space-grotesk-latin-ext-wght.woff2` | Space Grotesk, variable weight | Google Fonts latin-ext subset, v22 |
| `ibm-plex-sans-{400,500,600}-{latin1,latin2,latin3,greek,cyrillic}.woff2`, `ibm-plex-sans-700-{greek,cyrillic}.woff2` | IBM Plex Sans | `@ibm/plex-sans` 1.1.0, `fonts/split/woff2/*.woff2` |
| `ibm-plex-mono-{400,500}-{latin1,latin2,latin3,cyrillic}.woff2` | IBM Plex Mono | `@ibm/plex-mono` 2.5.0, `fonts/split/woff2/*.woff2` |

**Link-preview images (ticket 29, ADR-0009)** draw with Satori, which reads WOFF but not WOFF2 or variable fonts, so these WOFF files sit beside the site's:

| Files | Family | Source |
|---|---|---|
| `space-grotesk-{latin,latin-ext}-{500,700}-normal.woff` | Space Grotesk 500 and 700, static, latin and latin-ext (Satori takes the second under the name `Space Grotesk Ext`) | `@fontsource/space-grotesk` 5.3.0, `files/` |
| `IBMPlexSans-{Regular,SemiBold}.woff` | IBM Plex Sans 400 and 600, complete | `@ibm/plex-sans` 1.1.0, `fonts/complete/woff/` |
| `IBMPlexMono-Regular.woff` | IBM Plex Mono 400, complete | `@ibm/plex-mono` 2.5.0, `fonts/complete/woff/` |

IBM ships no Latin-1 split as WOFF, so the complete files are used, unmodified. The site itself never loads these.

**IBM's own split files are used unmodified**, because Plex carries the Reserved Font Name "Plex": a subset made by anyone else would have to be renamed.

**Licences:** `OFL-space-grotesk.txt` and `OFL-ibm-plex.txt`, which must ship with the files.
