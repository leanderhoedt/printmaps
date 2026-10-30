# Decision Pack — Gate A

**Date:** 2026-10-29 · **Status:** The owner's decisions of 2026-10-29 are recorded in §A (DP-01, DP-02, DP-AM, landing) along with DP-22. Everything else is a proposal, and no other approval is assumed.
Each item lists the choice, the recommendation, the alternatives and their effect. Gate-level status lives in `docs/DECISIONS.md`; per-item status lives here. ADRs are written when a choice is approved.

## A. Your choices needed now (Gate A)

**Owner decisions, 2026-10-29:**
- DP-01 → **Direction A** with conditions (ADR-0003).
- DP-02 → **Mark 1**, subject to final visual validation.
- DP-AM → **approved**, applied as spec v1.1.
- Landing → **land after green checks** (ADR-0002 amendment).

**2026-10-30:** AM-16, AM-17, D-026, D-027 and D-028 approved (spec v1.2). Still open: the validation designs (D-025) and confirmation of the D-028 formula (ADR-0005).

| ID | Decision | Recommendation | Alternatives | Effect | Reversibility |
|---|---|---|---|---|---|
| **DP-01** | Brand direction | See `docs/brand/BRAND-DECISION.md` (recommendation + side-by-side) | A Printed Atlas · B Workshop Index · a hybrid (rejected: the spec forbids mixing) | Sets tokens, type, components, social templates, OG renderer fonts | Costly after the SL3 brand slice ships; cheap now |
| **DP-02** | Mark/wordmark exploration | See `BRAND-DECISION.md` §5 | Mark 1 Sheet Point · Mark 2 Quadrant Register · Mark 3 Ruled Index · text-only wordmark | Favicon, OG, social lockups | Cheap until public launch (Gate C trademark check anyway) |
| **DP-AM** | Spec amendment batch | Approve AM-01…AM-15 and adopt **FR-051 retention, FR-052 privacy/removal requests, FR-053 admin hardening, FR-054 place gazetteer** as new IDs | Approve selectively · fold G-items into existing FRs without new IDs | `/to-tickets` covers the amended behaviour. Without this, tickets inherit the ambiguities in SPEC-AUDIT §3. | Text-only; reversible via ADR |

## B. Needed before public launch (Gate C). Not coding blockers.

| ID | Decision | Default until decided | Who |
|---|---|---|---|
| D-001 | Public name + domain + trademark | `siteName`/`siteUrl` config; working name only | You + counsel |
| D-008 | PREPTA URL, display name, official assets | Text-only "A project by PREPTA" (ADR-0003). Link omitted until `NEXT_PUBLIC_PREPTA_URL` is set. PREPTA panel hidden. | You |
| D-009 | Licensed starter dataset (Belgium pilot city cluster) | Demo fixtures only; importer built and tested | You + editor |
| D-010 | Data controller, contact email, privacy/terms text | `/privacy`, `/terms` stubs clearly marked "pending legal review"; production build fails without `CONTACT_EMAIL` | You + counsel |
| DP-16 | Production map tiles | Provider-agnostic `NEXT_PUBLIC_MAP_STYLE_URL`; local minimal style in dev | You (cost/terms) |
| DP-29 | SMTP provider | Mail adapter + local mail catcher | You |
| DP-28 | Hosting region | EU region for DB and functions | You + counsel (transfers) |

## C. Proposed defaults (no approval assumed)

Silence is **not** approval. Items that change canonical spec text (DP-04, DP-05, DP-06, DP-07, DP-08, DP-10, DP-11) are decided only through **DP-AM**. DP-06's search parser and DP-23 need their own amendments (AM-16, AM-17 in SPEC-AUDIT §8), which are not part of DP-AM. The rest are implementation choices within the spec. They stay *proposed* until a ticket implements them, and any of them can be reopened.

| ID | Decision | Recommendation (default) | Alternatives considered | Effect |
|---|---|---|---|---|
| DP-03 | Maker credit strings | **Superseded 2026-10-29:** the short form is "A project by PREPTA" (owner-approved, ADR-0003); the long form is proposed in `COPY.md` §2 (D-027). Originally proposed: long "…resource built by PREPTA…", short "built by PREPTA". Text only; no PREPTA logo until official assets arrive. | "by PREPTA", "created by", "Made by the team behind PREPTA" | One canonical wording everywhere. The Gate A prototypes vary casing and typography by concept; final strings live in the copy deck after the brand choice. Satisfies FR-030 / 043 / 044 and 02 §Brand architecture. |
| DP-04 | Evidence and claim labels | SPEC-AUDIT AM-07 table: **Editor checked**, **Owner reported**, **Imported from [source]**, **Owner claimed**, **Capabilities reviewed: n of m** | Keep "Owner confirmed" / "Editorially checked" / "Business claimed" | Removes overclaiming wording; one vocabulary in code, UI and docs. |
| DP-05 | `in_house_only` semantics | SPEC-AUDIT A-01 (excludes outsourced and unknown; per selected facet; ≥ 1 in-house with no selection) | Disable the toggle until a capability is selected (breaks scenario 2 as written) · exclude unknown only | Deterministic tests (TEST-SEAMS S1). |
| DP-06 | Search parsing + ranking | A-03 parser (place → taxonomy alias → text, shown as chips) + A-02 formula with an exhaustive input list | Plain full-text only (fails "city, shop or specialty") · weighting by evidence/completeness (rewards over-declaring, invites gaming) | Neutral, explainable ranking; methodology page can quote it. |
| DP-07 | Taxonomy and editorial copy source of truth | Repo files under `content/`, synced to DB by a tested script; admin taxonomy read-only in MVP | DB-only admin CRUD (more UI, weaker review trail) · Markdown-only without DB (breaks FK integrity) | Resolves the FR-037 conflict. Changing copy needs a commit, not a CMS (an acceptable MVP trade-off). |
| DP-08 | Owner edit auto-publish | **Off.** Every owner edit is a reviewed proposal; the allowlist stays empty until a signed-off ADR | Auto-publish contact fields now | Slower owner loop; no unreviewed public changes. |
| DP-09 | Share artwork scope | Public: copy link + Web Share + text-only share card. Owners/editors: all formats; logo/photo only with `share_assets` rights | Public gets everything · owners only | FR-018 and growth doc reconciled. |
| DP-10 | Removed/duplicate listings HTTP policy | 308 merged/renamed · 410 archived (generic page) · 404 suppressed/never published | 410 for suppressed (confirms existence of a privacy-suppressed listing) | Safe privacy default. |
| DP-11 | Index eligibility | City/capability pages indexable at ≥ 3 published shops (+ approved intro for cities); otherwise `noindex`; zero → 404 | Index everything (thin pages) · ≥ 5 | Satisfies FR-039 / 042 "no empty programmatic pages". |
| DP-12 | Stale/freshness | Stale queue at 12 months without editor check or owner confirmation; public freshness note at 18 months; no auto-removal | 6 months (heavy editorial load for a pilot) | FR-034 measurable. |
| DP-13 | Analytics | No client analytics and zero cookies for anonymous visitors; server-side daily aggregate counters for the 04 event dictionary | Privacy-friendly vendor now (needs consent/legal review first) | Scenario 12 trivially true. No consent banner needed for the MVP (counsel to confirm). |
| DP-14 | URL state and geolocation privacy | SPEC-AUDIT A-04 (bbox to 3 decimals; geolocated anchor to 2 decimals; never logged; push vs replace history) | Store exact lat/lng in the URL | Shared links don't leak precise user location. |
| DP-15 | Places and "near" search | Licensed, versioned **gazetteer** (municipalities, postal codes, regions, NL/FR/EN aliases); public search never calls a third-party geocoder | Public geocoding proxy (cost, privacy, ToS, outage dependency) | FR-012 / 047 simpler and more private. Data source licence to be verified (candidates: Statbel, bpost, GeoNames). |
| DP-17 | Shop coordinates provenance | Editors place pins manually (or use an official address registry if its licence allows), recorded in `coordinates_source` | Bulk third-party geocoding (storage often prohibited) | Licence-clean coordinates for a 100–200 shop pilot. |
| DP-18 | Data access approach (03 asks for an ADR) | SQL migrations as source of truth. `supabase-js` with generated types. Discovery as one SQL function behind `lib/discovery`. Public projection views. No ORM. | Drizzle/Prisma (a second schema source, harder RLS) | One typed path; RLS stays primary. An ADR at implementation start. |
| DP-19 | Image export renderer (03 asks for an ADR) | Next `ImageResponse` (Satori + resvg) for PNG. `sharp` for JPEG and EXIF stripping. Bundled TTF fonts. Template = brand-approved component. | Headless browser screenshots (heavy, slower, flakier) | Real bytes; deterministic; testable (seam S5). An ADR with the OG/export slice. |
| DP-20 | Admin/editor hardening | Role grants only via documented CLI/SQL; TOTP MFA for editor/admin required before Gate C | Magic link only | Closes email-compromise-equals-admin. |
| DP-21 | Retention schedule | SPEC-AUDIT G-01 periods | Keep everything (GDPR risk) | Purge job + tests (FR-051). |
| **DP-22** | Version control | **GitButler: one new lane per change; never worktrees; `/implement` per ticket instead of `/implement-spec`; `but land` only with your approval** | `/implement-spec` with worktrees (conflicts with your rule) | **ACCEPTED. Your instruction 2026-10-29. ADR-0002.** |
| DP-23 | Nomination website field | Optional; require URL **or** a "how do you know this shop" note. **Changes FR-020 text, so it needs AM-17 + your approval. Until then FR-020 applies as written (public URL required).** | Required URL | Small shops without sites can be nominated. |
| DP-24 | Language | English UI. NL/FR **search aliases** for taxonomy and places from day 1. Strings in one catalogue. | Full NL/FR UI now (out of MVP scope per §0.4) | Belgian users' native-language queries work without a translation project. |
| DP-25 | OSM data in pilot | **None imported.** Pilot data from shops' own public facts (no copied text/images), owner claims and editor checks | Import OSM `craft=printer` / `shop=copyshop` candidates (ODbL review first; quality uneven) | Avoids share-alike entanglement until counsel reviews it. |
| DP-26 | Backend platform | Keep **Supabase** (local stack gives Postgres/PostGIS, Auth magic links, Storage and a mail catcher with no keys) | Neon + separate auth/storage (more adapters, weaker local story) | Matches 03 and D-006. |
| DP-27 | Rate-limit defaults | SPEC-AUDIT G-12 numbers | No limits until abuse occurs | FR-022 / 046 testable. |

## D. What changes if you pick differently

- **Concept B instead of A:**
  - Swaps token and type tables (`CONCEPT-B` §3–4).
  - Process codes become UI vocabulary, so the taxonomy files gain a `code` field.
  - The OG renderer must embed static Archivo instances.
  - Owner/admin screens need extra care so condensed uppercase doesn't hurt readability.
  - None of this touches data, ranking or tests outside S5 golden images.
- **Rejecting DP-AM:** tickets are still cut from FR-001–050, but each ambiguous FR carries an open question. Expect rework in S1/S2/S6.
- **Rejecting DP-13** (wanting a vendor now): adds consent UI, a legal review and scenario-12 test variants before any vendor script ships.
