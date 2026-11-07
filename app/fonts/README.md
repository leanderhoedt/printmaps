# Bundled fonts (SIL Open Font License 1.1)

Loaded with `next/font/local` in `app/layout.tsx`, so `next build` needs no network (ticket 02, ADR-0006 choice 11). DESIGN-TOKENS §3 names the families.

**Coverage:** Latin-1 only: English, Dutch, French and German text, curly quotes, dashes, the ellipsis and the euro sign. `next/font/google` also served Latin Extended, Greek and Cyrillic on demand. Those glyphs now fall back to the system font, one character at a time. Revisit when a listing needs Latin Extended letters, for example a shop name with ş, ğ or ł: then add IBM's Latin2/Latin3 split files and Space Grotesk's latin-ext subset as extra faces.

| Files | Family | Source |
|---|---|---|
| `space-grotesk-latin-wght.woff2` | Space Grotesk, variable weight (500 and 700 used) | Google Fonts latin subset, v22 |
| `ibm-plex-sans-{400,500,600}-latin1.woff2` | IBM Plex Sans | `@ibm/plex-sans` 1.1.0, `fonts/split/woff2/*-Latin1.woff2` |
| `ibm-plex-mono-{400,500}-latin1.woff2` | IBM Plex Mono | `@ibm/plex-mono` 2.5.0, `fonts/split/woff2/*-Latin1.woff2` |

**Link-preview images (ticket 29, ADR-0009)** draw with Satori, which reads WOFF but not WOFF2 or variable fonts, so these WOFF files sit beside the site's:

| Files | Family | Source |
|---|---|---|
| `space-grotesk-latin-{500,700}-normal.woff` | Space Grotesk 500 and 700, static, latin | `@fontsource/space-grotesk` 5.3.0, `files/` |
| `IBMPlexSans-{Regular,SemiBold}.woff` | IBM Plex Sans 400 and 600, complete | `@ibm/plex-sans` 1.1.0, `fonts/complete/woff/` |
| `IBMPlexMono-Regular.woff` | IBM Plex Mono 400, complete | `@ibm/plex-mono` 2.5.0, `fonts/complete/woff/` |

IBM ships no Latin-1 split as WOFF, so the complete files are used, unmodified. The site itself never loads these.

**IBM's own split files are used unmodified**, because Plex carries the Reserved Font Name "Plex": a subset made by anyone else would have to be renamed.

**Licences:** `OFL-space-grotesk.txt` and `OFL-ibm-plex.txt`, which must ship with the files.
