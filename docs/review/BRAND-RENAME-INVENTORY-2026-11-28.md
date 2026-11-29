# Renaming to "Print Shop Map": what it touches (inventory, 2026-11-28)

The owner's decision (D-082): the public brand will be **Print Shop Map** (owner 2026-11-29; first recorded as Print Shops Map), at
`printshopmap.com`. Nothing is
renamed yet; this lists what a rename would change, from a search of the repository on 2026-11-28 ("Print Shop Atlas",
"print-shop-atlas", any case). PRODUCT-SPEC §0.1 calls "Print Shop Atlas" a working name and asks for trademark and
domain clearance before the first public deployment. The approved identity (ADR-0003) is named for the atlas, so a new
name and wordmark are a brand change for the owner's approval (CLAUDE.md).

## Seen by visitors

| What | Where | Note |
|---|---|---|
| Site name, page titles, description, attribution | `messages/en/brand.json` (`name`, `home`, `longAttribution`) | `app/layout.tsx` builds every title from `brand.name`, and capability and place pages use it too |
| Copy that spells the name out | `messages/en/mail.json` (21), `og.json` (5), `admin.json` (5), `brand.json` (3), `social.json` (2), `system.json` (2), `share.json`, `contact.json`, `auth.json` (1 each) | 41 lines, 38 of them outside `brand.json`, write the name out instead of reading `brand.name`. First step of a rename: make them read it. Copy was owner-approved (COPY-* reviews) |
| Pages | `content/pages/about.md`, `methodology.md`, `press.md`, `privacy.md`, `terms.md` | The legal pages need counsel's review anyway |
| Logo files | `public/brand/psa-*.svg` (8): the name is in each `<title>`. The mark itself ("Sheet Point") has no letters | Titles only, unless the mark changes too |
| Wordmark images | `public/brand/psa-lockup-*.png` (6) and the press kit's downloads (`components/press/logo-downloads.tsx`) | New artwork: the wordmark reads "Print Shop Atlas" |
| Link previews | `lib/og/*`, `lib/social/cards.tsx` (text from `og.json` and `social.json`) | They follow the messages |
| Authenticator apps | `app/admin/mfa/actions.ts`: the TOTP issuer is `brand.name` | Factors already registered keep the old label (cosmetic) |
| Downloads and links | `lib/privacy-export.ts` (file name `print-shop-atlas-personal-data-…`), `lib/prepta.ts` (`utm_source=print-shop-atlas`) | A changed `utm_source` splits PREPTA's statistics |
| Domain and mail | `NEXT_PUBLIC_SITE_URL`, `MAIL_FROM`, `CONTACT_EMAIL` | Configuration only: `printshopmap.com`, `mail.printshopmap.com` |

## Not seen by visitors (rename optional)

- `package.json` `name`, `compose.yaml` `name` (the local Docker project; renaming it starts new local volumes),
  comments in `app/tokens.css` and `app/globals.css`, `.env.example`, `README.md`, the demo and fixture sources in
  `db/seed.sql`, `app/design-system/page.tsx` (local only).
- Keep: the cookie prefix `atlas` (`lib/auth/auth.ts`; changing it signs everyone out), the database roles
  `atlas_*`, the Neon project `print-maps`, the Vercel project `printmaps`, `lib/map/shell.ts` and other code names.
- **Named from the domain (2026-11-29), before they exist:** the tile Worker and bucket `printshopmap-tiles`, the
  buckets `printshopmap-media` and `printshopmap-evidence`, the Turnstile widget `printshopmap`.
  One set, no `-staging` copies (owner 2026-11-29); created 2026-11-29 (STAGING-CONFIG §3).

## Tests and documents

- Tests that assert the name: 22 files (unit: `chrome-copy`, `share-text`, `mail-templates`, `totp`; integration:
  `gazetteer`, `import-apply`, `privacy-lock`, `sign-in`, `proxy-unavailable`; e2e: `chrome`, `landing`, `editorial`,
  `press`, `share`, `og`, `sign-in`, `imports`, `imports-publishing`, `nomination-publishing`, `unclaim-publishing`,
  `staff.ts`; and `tests/fixtures/media/make.mjs`). Most read the name from the copy; they follow it.
- The tracked screenshots (`docs/review/stack-validation/`, `pnpm test:e2e:evidence`) show the old name until
  regenerated.
- Documents: 73 files under `docs/` name the atlas (spec, brand system, ADRs, glossary, reviews, tickets). The brand
  documents (`docs/brand/`: logo, marks, validation, prototypes) hold the approved identity. Dated reviews and the
  lane log stay as written.

## Suggested order, when the owner decides

1. Clearance of the name and the domain (PRODUCT-SPEC §0.1); the brand decision (wordmark, whether the mark stays).
2. One lane: the 38 written-out strings read `brand.name`; `brand.json` changes; the tests follow.
3. Artwork: the lockups and the press kit; the SVG titles.
4. Pages and legal text with counsel; `utm_source` with PREPTA.
