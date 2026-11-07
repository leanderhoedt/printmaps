# ADR-0009: Link-preview images rendered by Next.js `ImageResponse`

**Status:** Accepted (Claude, 2026-11-07, ticket 29; an implementation choice inside ADR-0006, no new dependency)
**Context:** FR-017, FR-040, FR-049; docs/04 (Open Graph); D-025 (approved OG designs, `docs/brand/screenshots/social/`); docs/03 decision point "image renderer".

## Decision

Link previews for the home page and shop profiles are 1200×630 PNGs rendered on the server by Next.js `ImageResponse` (`next/og`, which bundles Satori and resvg), through the `opengraph-image` file convention:

- `app/opengraph-image.tsx` serves the home preview.
- `app/shops/[slug]/opengraph-image.tsx` serves a shop's preview.
- Neither sits under `/api`, so robots rules never block them.

Shared parts live in `lib/og/`:

- **Fonts.** The faces are embedded from `app/fonts/`. Satori reads TTF, OTF and WOFF, but not WOFF2 or variable fonts, so these are WOFF files beside the site's WOFF2:
  - IBM Plex Sans 400 and 600, and Plex Mono 400: IBM's own complete WOFF files, unmodified, because of the Reserved Font Name "Plex";
  - Space Grotesk 500 and 700: Fontsource 5.3.0 static WOFF; this font has no reserved name.
- **Colours.** They are read from `app/tokens.css` at render time, so the images use the brand's values and no raw colour is written in code.
- **Mark.** The brand mark is embedded from `public/brand/`.

A shop's preview reads only `getPublishedShop`, the published projection already cached and tagged per shop. So:

- the image follows publishing, suppression and precision changes (ticket 25's tags);
- an unknown, unpublished or suppressed slug gets the same 404 as the profile (K-11);
- it shows no contact data and no stored point.

## Alternatives

- **A headless browser** (Playwright or Puppeteer) taking screenshots: heavy at runtime, slow cold starts, a second rendering engine to secure.
- **Images made at build time:** profiles change on publishing, so they would go stale.
- **A hosted image service:** a new processor of listing data, and a dependency on a third party for something Next.js already does.

## Consequences

- Satori supports a subset of CSS: flexbox, no grid, inline styles. The cards are written for it in `lib/og/`, not reused from the page components.
- **Background.** The approved designs show a street map from OpenStreetMap behind the card. Until the owner decides on map data and tiles (ticket 22), the images use a plain ink ground with the crop marks; a street map needs the licensed data. This follows from data rights, not from a change of design.
- The PNGs carry five more font files (about 280 KB) in the repository, with their licences.
- **Suppression reaches every copy we serve, not every copy others keep.**
  - Our copies: the image route is dynamic and answers `public, max-age=0, must-revalidate`, and the Proxy checks a listing's status on every request (ADR-0007 amendment).
  - Copies kept by others: link unfurlers (Facebook, X, Slack, messaging apps) cache a fetched preview on their own side. Removing it there needs their tools; the runbook names them (ticket 64).
- **Load.** The faces, colours and marks are read once per server process. Each image is still drawn per request until a rate limit (ticket 64) or a cached copy is warranted by load.
- **Long records.** A shop's name steps down in size and takes at most two lines, long words break, and labels and evidence end in an ellipsis. The mark and the maker credit are pinned to the card's bottom, so a long record can never push them off.
