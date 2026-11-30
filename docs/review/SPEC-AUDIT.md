# Spec Audit — PSA-SPEC-001 v1.0

**Date:** 2026-10-29 · **Phase:** Gate A (pre-implementation) · **Status:** Proposed. Nothing here changes the canonical spec until a human approves it.
**Inputs read in full:** `CLAUDE.md`, `GLOSSARY.md`, `README.md`, `docs/01`–`06`, `docs/DECISIONS.md`, `docs/STATUS.md`, `docs/adr/0001`, `prompts/01`, `prompts/02`, Matt Pocock `implement`, `implement-spec` and `to-tickets` skills.
**Companions:** `DECISION-PACK.md` (choices), `TEST-SEAMS.md` (verification), `IMPLEMENTATION-PATH.md` (slices).

## 1. Verdict

The spec is **strong and implementable**. It has testable FRs, clear non-goals, and real trust, privacy and neutrality rules. Problems found:

| Severity | Count | Summary |
|---|---|---|
| ✗ Contradiction | 7 | 1 FR-level (FR-037 taxonomy source of truth), 1 workflow-level (worktrees vs your GitButler rule, resolved by ADR-0002), 1 token-vs-WCAG, 4 vocabulary/copy/doc-tree conflicts |
| ◐ Needs a rule | 19 | Mostly search semantics, labels, HTTP policy, thresholds |
| ＋ Gap | 16 | Retention, data-subject requests, analytics consent, admin hardening, gazetteer, slug history, location precision… |
| ⚠ Legal/privacy risk | 21 | Each has a concrete acceptance measure in §5 |

**Fix before `/to-tickets`.** These change ticket content:

| # | Item | Ref |
|---|---|---|
| 1 | Label vocabulary | C-03, AM-07 |
| 2 | `in_house_only` semantics | A-01, AM-01 |
| 3 | Ranking formula | A-02, AM-02 |
| 4 | Search parsing | A-03 |
| 5 | Taxonomy source of truth | C-02, AM-10 |
| 6 | Removed-listing HTTP policy | A-05, AM-04 |
| 7 | New FR-051…FR-054 adopted or folded (FR-055 only if counsel requires it) | §4 |
| 8 | Brand direction | `BRAND-DECISION.md` |

FR-by-FR verdicts (§6): **16 ✓ clear**, **33 ◐ needs a rule or acceptance addition**, **1 ✗ conflict** (FR-037).

## 2. Contradictions

| ID | Conflict | Where | Recommendation | State |
|---|---|---|---|---|
| C-01 | Your rule "every change in a new GitButler lane, never worktrees" conflicts with `/implement-spec`, which runs each implementer "in its own worktree on its own branch". The docs also assume worktrees. | `prompts/02` §Workflow; `docs/06` step 3; `implement-spec/SKILL.md` step 4; GLOSSARY "Integration branch" | Use `/implement` per ticket, one lane per ticket. Approved lanes reach `main` via `but land` with human approval. | **Resolved** by `docs/adr/0002-gitbutler-lanes-no-worktrees.md` (your instruction, 2026-10-29) |
| C-02 | Taxonomy lives in "version-controlled Markdown" (FR-037) vs "Admin-maintained taxonomy" (§3) and a `taxonomies` DB table (03). Growth wants editors to work "without a developer deploy". | FR-037, spec §3, 03 schema, 04 §Marketing release | Taxonomy definitions and editorial copy are canonical in repo files (`content/taxonomy/*.yaml`, `content/**/*.md`). A seed/sync script upserts them into `taxonomies` (stable IDs for foreign keys). Admin UI shows the taxonomy read-only in the MVP. Business records stay in the DB. | Proposed (DP-07, AM-10) |
| C-03 | Evidence and claim vocabulary has 4–5 variants: `imported` / `source_reported` / "Imported"; `owner_declared` / "Owner confirmed" / "Owner reported"; `editor_verified` / `editor_verified_with_evidence` / "Editorially checked" / "Capabilities reviewed" / "Editor verified"; "Owner claimed" / "Business claimed". **"Owner confirmed" overstates certainty.** | spec §3, §6, FR-029; 02 copy; 05; GLOSSARY | One mapping: internal enum → public label → tooltip (AM-07). Public labels: **Editor checked**, **Owner reported**, **Imported from [source]**, **Owner claimed**. | Proposed (DP-04) |
| C-04 | FR-030 calls the PREPTA link a "Sponsor link" and §2 says "transparent sponsor credit". The brand architecture says PREPTA is "the maker, not a hidden sponsor", and the glossary uses "Maker disclosure". | FR-030, spec §2, 02 §Brand architecture | Replace "sponsor" with "maker" (AM-08). | Proposed |
| C-05 | Maker credit string has 5 variants: "built by", "by", "created by", "Made by PREPTA", "Made by the team behind PREPTA". | FR-030, 02, 04 | One long form plus one short lockup (DP-03). | Proposed |
| C-06 | The provisional token `--vermillion #EC5037` fails WCAG AA for normal text on paper (**3.31:1**) and as a button fill with a white 16px label (**3.64:1**). FR-004 and 02 require AA. | 02 token table vs FR-004 | Keep `#EC5037` for graphics and ≥ 24px display. Add `--vermillion-ink #C2381F` (4.93:1 on paper; white on it is 5.41:1). Also: muted on sage is 4.17:1, so large text only. Computed by `docs/brand/tools/contrast.mjs` (exit 0). | Proposed (AM-14, ADR at brand selection) |
| C-07 | The tree lists `docs/tickets/` and `docs/decisions/`, but the configured tracker is `.scratch/` and decisions live in `docs/DECISIONS.md` + `docs/adr/`. | 03 §File structure | Remove both from the tree (AM-15). | Proposed |

Minor wording conflicts are folded into amendments:
- Hero support line differs between spec §7 and 02.
- FR-044 says "`/launch` or `/press`" but the route table has only `/press`.
- 04 omits OG for category pages, while FR-040 includes them (FR-040 wins).

## 3. Ambiguities that need a rule

| ID | FR | Question | Proposed rule (default if you don't object) |
|---|---|---|---|
| A-01 | 007, scenario 2 | What does `in_house_only` mean with and without selected capabilities? Does it exclude outsourced, unknown, or both? | Excludes **both** `outsourced` and `unknown`. If a capability facet has selections, at least one selected capability in **each** such facet must be `in_house`. With no capability selected, the shop must have **≥ 1** `in_house` capability. Evidence level is never a filter input (it is a label). |
| A-02 | 011 | What is "relevant match"? | **With text:** exact name/alias match > name/alias prefix > trigram similarity ≥ 0.3 on name/alias, then distance to the search anchor (place centroid or map centre), then normalised name, then id. **Without text:** distance to anchor, then name, then id. **Never** inputs: claim status, PREPTA relationship, media, completeness, number of declared capabilities (that would reward over-declaring), recency. Published in `/methodology`. |
| A-03 | 006 | What does the one search box match? (02 copy says "city, print shop or specialty".) | Parse the input in this order: **place** (gazetteer name/alias/postal code, NL/FR/EN), then **taxonomy alias** (e.g. "zeefdruk", "sérigraphie", "riso" → `screen_print`/`risograph`), then the remainder as **name/alias text**. Parsed parts become visible removable chips. Pure function, unit-tested (TEST-SEAMS S1). |
| A-04 | 005, 008, 012 | Auto-update on pan? What goes in the URL? History behaviour? | URL keys: `q, place, process, product, finishing, region, inHouse, trade, sort, view(list\|map), sel, bbox`. `bbox` is rounded to 3 decimals; a geolocated "near me" anchor is rounded to 2 decimals (~1 km) and **never** logged. Filter changes `pushState`; pans `replaceState`. Desktop list follows the map (debounced 300ms) with an opt-out checkbox and a polite live-region count. Unknown or invalid keys are dropped with a dismissible notice and the page never 500s. |
| A-05 | 019 | Redirect, 404 or 410? | Merged duplicate: **308** to the canonical slug. Renamed: **308** via slug history. Archived (closed/withdrawn): **410** with a generic "no longer listed" page (no name). Suppressed (moderation/privacy): **404** generic. Never-published: **404**. All are excluded from sitemap, search, OG and the API. |
| A-06 | 039, 042 | When is a city or capability page indexable? | Indexable and in the sitemap only if it has **≥ 3 published shops** **and** (for city pages) an approved intro (`approved_by` + date in frontmatter). Otherwise it renders for users with `noindex` and no sitemap entry. Places with 0 shops: 404. |
| A-07 | 034 | What is a "stale record"? | `last_checked_at` (editor) **and** `owner_confirmed_at` both older than **12 months** puts it in the stale queue. Public freshness note appears after 18 months. Nothing is auto-removed. |
| A-08 | 029 | "Capabilities reviewed" without an aggregate trust score? | Show a **fact count**, not a score: "Capabilities reviewed: 1 of 5 checked by an editor · 03 Sep 2026". Never a combined badge, percentage or stars. |
| A-09 | 020 | Is a public URL required for nominations? | **Optional.** Many small shops have none. Require name + city + (URL or a free-text "how do you know this shop"). |
| A-10 | 018, 027, 041 | Who can generate share artwork? | **Everyone:** copy link, Web Share, and a text-only share card (public fields only, no logo). **Claimed owners and editors:** all three formats, plus a logo/photo when the media rights scope includes `share_assets`. |
| A-11 | 042 | What are "localized geography assumptions"? | Interpreted as: `LocalBusiness` with `addressCountry=BE` and real fields only; no `aggregateRating`; English pages with `lang="en"` and no hreflang until translations exist; Belgian address formatting. |
| A-12 | 031 | Who verifies the PREPTA URL and product claims, and where? | `NEXT_PUBLIC_PREPTA_URL` plus `content/prepta-resource.md`, whose frontmatter carries `approved_by`, `approved_on` and `claims_source`. The panel renders only if both exist. No runtime fetch of PREPTA's site. |
| A-13 | 026 | Which "harmless updates" may auto-publish? | **None in the MVP.** The flag `OWNER_AUTOPUBLISH_FIELDS` exists but is empty until policy signoff. |
| A-14 | 036 | What does rollback mean after records were edited or claimed? | Rollback **suppresses** batch records unchanged since import. Edited or claimed records are flagged for review, never deleted. The audit keeps the batch ID. *(Ticket 57: a never-public draft is deleted instead, ADR-0010, D-063.)* |
| A-15 | 009 | Co-located shops never split at max zoom. | At max zoom a cluster opens a list popover, so every shop is reachable. |
| A-16 | 047 | "PREPTA website unavailable"? | There is no runtime dependency, so it is a plain outbound link. Nothing to degrade. |
| A-17 | 007 | What is the region facet? | Belgian regions (Flanders/Brussels/Wallonia) and provinces from the gazetteer. NL/LU added later without a schema change. |
| A-18 | 007 | What does trade-only filter on? | `client_type` contains `trade` (owner reported or editor checked). It is labelled "Serves the trade (as reported)". *Superseded by D-084 §13 (owner, 2026-11-29):* the filter is "Serves the trade (as reported)", not trade-only, and any evidence label counts (owner reported, imported or editor checked), as the fixtures (D03 imported, D09 owner reported) and ticket 106 assume. |
| A-19 | 038 | What is "moderation latency"? | Median and p90 time from `submitted` to `decided`, per queue, rolling 30 days, computed from audit events. |

## 4. Missing requirements (gaps)

You decide whether these become **new FR IDs** (recommended: keeps traceability honest) or fold into existing FRs as acceptance criteria. Existing FR-001–FR-050 IDs are untouched either way.

| ID | Gap (source) | Proposed requirement | Proposed home |
|---|---|---|---|
| G-01 | Retention and purge: required by 05, but no FR | Retention schedule (pending claims 90d after decision; rejected submissions 180d; abuse fingerprints 24h, salted hash; inactive accounts 24 months with notice). A scheduled purge job and a test prove expiry. | **FR-051 (new)** |
| G-02 | Removal/privacy requests from non-owners (05 "direct deletion/suppression request channels"; 06 "explicit queue priority") | FR-021 form gets types `correction`, `report a problem`, `removal / privacy request`. Privacy requests go to a priority queue with an SLA timer. A temporary suppression can be applied while under review. | **FR-052 (new)** or amend FR-021 |
| G-03 | Analytics and consent: scenario 12 tests it, but only PREPTA events have an FR (033) | MVP: **no client analytics and no non-essential cookies**. Aggregate counters are server-side only. A consent UI is built only if a vendor is approved later. | Amend **FR-033** scope to "PREPTA referral events and all site analytics" |
| G-04 | Admin/editor hardening: magic link alone means email compromise equals admin | Roles granted only via a documented CLI/SQL procedure. TOTP MFA required for `editor`/`admin` before Gate C. Shorter admin sessions. Admin actions re-check the role server-side. | **FR-053 (new)** |
| G-05 | Place gazetteer: FR-006/007/039 need cities, postal codes, regions and NL/FR/EN aliases with a licence | A versioned gazetteer table seeded from a licence-checked source (candidates: Statbel municipality list, bpost postal codes, GeoNames; licences to be verified). Public "near" search uses the gazetteer, not a third-party geocoder. | **FR-054 (new)** |
| G-06 | Slug history (merges/renames, FR-019) | `shop_slugs(shop_id, slug, is_current)` drives the 308 redirects. | Amend FR-019 |
| G-07 | Location precision for residential/sole traders (05) | `location_precision` ∈ `exact`, `city`, `hidden`. The profile and map show a city-level area, not a pin, when `city`. | Amend FR-014 |
| G-08 | "Stories" nav item has no route | `/stories` LATER, hidden until content exists. | Note in FR-002 |
| G-09 | Footer "contact" has no route or address (blocked by D-010) | `/contact` shows `CONTACT_EMAIL`. Production build fails if it is unset. | Amend FR-002 |
| G-10 | Media rights **scope** (display vs share artwork vs press) | `media_assets.allowed_uses[]` ∈ `profile`, `share_assets`, `press`. Every render path checks it. | Amend FR-016 |
| G-11 | GDPR Art. 14 notice to listed businesses whose data came from other sources | Counsel decides the mechanism (transactional "your listing is live" email vs Art. 14(5)(b) public notice). The app supports a one-time transactional notice per published listing, logged. | Legal decision → FR-055 if needed |
| G-12 | Concrete rate-limit numbers (FR-022/046) | Defaults: nominations 5/h/IP-hash; corrections 10/h; auth emails 3/15min/address and 20/h/IP-hash; search API 120/min/IP-hash. Returns 429 with a human cooldown. | Amend FR-022, FR-046 |
| G-13 | Monitoring and incident response (06) | Error tracking with PII redaction, provider-error counters, runbook. | Gate C checklist (not an FR) |
| G-14 | Backups and restore drill (05/06) | Documented and rehearsed on staging. | Gate C checklist |
| G-15 | i18n readiness (spec §0.4) has no acceptance criteria | All UI strings in one message catalogue. Taxonomy and places carry NL/FR aliases **for search** from day 1, even though the UI is English. | Amend FR-006 |
| G-16 | Demo-data production guard (03) is only implied | Production build/start fails if `DEMO_MODE=true`, or if any `is_demo` row is published in a non-demo environment. CI test. | Amend FR-050 |

## 5. Privacy, legal and rights risks

*This is product and engineering guidance, not legal advice. Items marked **Counsel** need a qualified human before Gate C.*

| ID | Risk | Concrete acceptance measure | Gate |
|---|---|---|---|
| R-01 | Sole-trader listings are personal data (GDPR) | Legitimate-interest assessment documented (**Counsel**). City-level location when residential (G-07). Only necessary fields. Removal request path ≤ 2 clicks from every profile. | C |
| R-02 | OSM/ODbL share-alike if OSM-derived data enters the DB or exports | **No OSM import in the pilot.** If added later: a separate `sources` row with licence, rendered attribution, and a legal review before any bulk import or export (**Counsel**). The importer rejects rows without licence metadata. | B/C |
| R-03 | Geocoder terms may forbid storing results | `shops.coordinates_source` is required (`manual_pin` \| `official_registry` \| `provider:<name>`). A provider is used only if its terms allow permanent storage. Default is manual pin placement by an editor. | B |
| R-04 | Map-tile provider sees visitor IPs; attribution is required | The privacy notice names the provider. Attribution is visible at 360 and 1440 (e2e assertion). Tiles are lazy-loaded only on the map view. | B/C |
| R-05 | Copying shop descriptions or images from websites infringes copyright | Descriptions are written neutrally by editors or owners (`description_author` stored). Media can't be published without licence, holder and `allowed_uses`. | B |
| R-06 | EU database right if records are extracted from other directories (Google, Gouden Gids, etc.) | The import form requires source + allowed-use assessment. Batches from prohibited sources are rejected by policy (human checklist). | C |
| R-07 | Claim hijacking | Multi-signal evidence, editor approval, competing-claim conflict view, notice to existing owners, audit. Scenario 6 plus a dedicated competing-claim test. | B |
| R-08 | False capability claims and disputes | `owner_declared` is never rendered as "Editor checked". Owner edits to an editor-checked capability downgrade it to Owner reported. A dispute goes through FR-021/052. | B |
| R-09 | Third-party requests (fonts/CDNs) leak IPs | Self-host fonts. Public pages load no third-party origins except the tile provider (CSP + e2e network assertion). | B |
| R-10 | ePrivacy cookies | Anonymous visitors get **zero** cookies (scenario 12 asserts it). The auth cookie is set only after sign-in. | B |
| R-11 | Open redirect via an outbound-click tracker | **No `/out?url=` redirector.** Direct links with `rel="noopener noreferrer"`. Counting, if any, via `sendBeacon` to an aggregate endpoint. | B |
| R-12 | SSRF via submitted URLs | The MVP **never fetches** submitted URLs server-side. A later website check needs an egress-filtered fetcher (private ranges, redirects, timeouts). | B |
| R-13 | Leakage via cache, OG, sitemap or search | Public projection views + tag invalidation + scenario 7. Third-party caches (social previews, search engines) are outside our control. The runbook covers the Search Console removal tool and re-scrape requests. | B/C |
| R-14 | CSV formula injection in admin exports | Prefix cells starting with `= + - @` on export. Import treats all cells as text. | B |
| R-15 | Accidental PREPTA sales list | No admin export contains owner or claimant emails. No CRM integration. A test asserts the export column allowlist. | B |
| R-16 | Name/trademark/domain ("Print Shop Atlas") | BOIP/EUIPO search and domain purchase by a human (**Counsel**). The code uses `siteName`/`siteUrl` config. | C |
| R-17 | Hosting region and international transfers | EU regions for DB and app functions. DPAs and transfer mechanisms reviewed (**Counsel**). | C |
| R-18 | Magic-link abuse and account enumeration | Single-use, short-lived links. Identical response whether or not the address exists. Rate limits (G-12). | B |
| R-19 | Abuse-signal retention | IP stored only as an HMAC with a daily-rotated secret, deleted after 24h (G-01). | B |
| R-20 | Accessibility obligations | WCAG 2.2 AA target, axe in CI, a manual VoiceOver pass before Gate C. | B/C |
| R-21 | Community posting (Reddit/Instagram): disclosure, anti-spam, platform rules (`docs/04`) | No code path posts to Reddit or Instagram. Reddit or social tools in the agent environment are never used to post without the owner's explicit per-post authorisation. Templates carry the maker disclosure, plus the first-person affiliation line on Reddit (TEST-SEAMS S8). A human checks each community's current self-promotion rules before posting, and never posts identical content across subreddits (`docs/04` §Reddit launch policy). | C |

## 6. FR-by-FR audit (all 50)

Legend: ✓ clear and testable as written · ◐ testable once the referenced rule is adopted · ✗ conflict. "Seam" refers to `TEST-SEAMS.md`. "Local" means it can be verified with no vendor keys.

| FR | V | Finding | Recommendation / acceptance addition | Seam | Local |
|---|---|---|---|---|---|
| 001 | ◐ | The example hero copy omits geography and maker, which FR-001 requires. "Atlas preview" with no data risks fake pins. | The hero must include "Starting in Belgium" and "built by PREPTA". Chips only for taxonomy with ≥ 1 published shop. The preview plots only real published markers, otherwise an honest empty plate. | S6, S7 | ✓ |
| 002 | ◐ | No `/stories` route; no "corrections"/"contact" targets; contact address unknown | `/methodology#corrections`, `/contact` (G-09), Stories hidden | S7 | ✓ (contact blocked for prod) |
| 003 | ✓ | — | Counts come from published, non-demo rows and are invalidated on publish/suppress | S6, S8 | ✓ |
| 004 | ✓ | Token contrast failures (C-06) | `contrast.mjs` in CI; axe on all public routes; keyboard path test | S7 | ✓ |
| 005 | ◐ | Viewport behaviour and announcements are undefined | A-04; phones default to list | S7 | ✓ |
| 006 | ◐ | Parsing undefined; specialty search implied by copy | A-03; NL/FR aliases (G-15) | S1, S7 | ✓ |
| 007 | ◐ | `in_house_only`, region and trade semantics | A-01, A-17, A-18; counts are total matches, not page size | S1 | ✓ |
| 008 | ◐ | URL schema undefined | A-04; round-trip property test | S1, S7 | ✓ |
| 009 | ◐ | Where clustering happens; co-located shops | Server returns points ≤ 500 per bbox, else grid aggregates. A-15. Popover content is escaped text. | S1, S7 | ✓ |
| 010 | ✓ | — | `/explore` SSR list + native GET filter form (works with JS off); tiles-down banner | S7 | ✓ |
| 011 | ◐ | Ranking formula undefined | A-02; invariance tests (claim, media, completeness don't change order) | S1 | ✓ |
| 012 | ◐ | Precise coordinates could leak via URL or logs | A-04 rounding; no coordinate logging; permission only on button press | S7, S9 | ✓ |
| 013 | ◐ | What "validated destinations" means | Write-time validation: `https?:` only, no credentials, punycode shown for IDN, no redirector (R-11) | S2, S7 | ✓ |
| 014 | ◐ | No location precision; "last checked" ambiguous | G-07; show "Editor checked" and "Owner updated" dates separately | S6, S7 | ✓ |
| 015 | ✓ | — | "Not provided" rendering; label truthfulness test | S6 | ✓ |
| 016 | ◐ | Rights scope missing | G-10; alt text required to publish media | S5 | ✓ |
| 017 | ✓ | — | OG uses a public-field allowlist; works signed out | S5, S6 | ✓ |
| 018 | ◐ | Public vs owner export scope | A-10 | S5 | ✓ |
| 019 | ◐ | Policy undefined | A-05 + G-06 | S6 | ✓ |
| 020 | ◐ | URL requirement; bot defence | A-09; honeypot + min-fill-time + rate limit; no CAPTCHA unless abuse is observed | S2 | ✓ |
| 021 | ◐ | No removal/privacy type | G-02; evidence URL optional | S2 | ✓ |
| 022 | ✓ | — | Dedupe signals as the FR states: canonical URL (website domain), normalised name (case/diacritics/legal suffixes BV, BVBA, SRL, NV, SA stripped), **proximity** (≤ 150 m when coordinates exist, same postal code when only a city is given) and **country**. Optional enterprise number (KBO/BCE) is an extra signal. Ambiguous cases go to a human. | S2 | ✓ |
| 023 | ◐ | Notification consent storage/retention | Separate `notify_email` with consent timestamp; purged per G-01 | S2, S9 | ✓ |
| 024 | ◐ | Server-verified session; enumeration; admin strength | Verify on the server every request (confirm the current Supabase SSR API at build time); R-18; G-04 | S3, S4, S11 | ✓ (local inbox) |
| 025 | ◐ | Evidence types and conflict handling | Evidence: role statement + optional private document + email-at-domain signal + editor callback note. A competing claim freezes auto-paths and notifies existing owners. | S3 | ✓ |
| 026 | ◐ | Auto-publish undefined | A-13; owner edits create a proposal; evidence downgrade (R-08) | S3 | ✓ |
| 027 | ✓ | — | Owner exports need no marketing opt-in | S5 | ✓ |
| 028 | ◐ | Erasure vs audit | Audit keeps a pseudonymous actor ID; the user row is erased; legal hold flag (**Counsel**) | S3, S9 | ✓ |
| 029 | ◐ | Labels and "reviewed" semantics | AM-07, A-08 | S6 | ✓ |
| 030 | ◐ | "Sponsor" wording | AM-08; text-only credit until assets are approved | S8 | ✓ (URL blocked) |
| 031 | ◐ | Verification mechanism | A-12; feature-flagged; owner-only | S3, S8 | ✓ with a test-only `.example` URL; prod blocked |
| 032 | ✓ | — | Ranking invariance + no newsletter + no contact export tests | S1, S9 | ✓ |
| 033 | ◐ | Scope too narrow | G-03 | S9 | ✓ |
| 034 | ◐ | "Stale" undefined | A-07 | S2 | ✓ |
| 035 | ◐ | Merge semantics | Merge: slugs → 308, memberships move (conflicts → editor), capabilities union keeping each fact's provenance, media move with rights | S2 | ✓ |
| 036 | ◐ | Rollback semantics; formula injection | A-14, R-14; 5 MB / 5,000 row cap | S10 | ✓ |
| 037 | ✗ | Taxonomy source of truth conflict | C-02 / AM-10 | S8 | ✓ |
| 038 | ◐ | Metric definitions | A-19; counts from DB only | S2 | ✓ |
| 039 | ◐ | Gazetteer, thresholds, approval metadata, slug language | G-05, A-06; English exonyms as canonical slugs, NL/FR aliases redirect (`/places/be/gent` → `/places/be/ghent`) | S6 | ✓ |
| 040 | ✓ | — | Satori needs TTF/OTF/WOFF (not WOFF2); counts from DB | S5 | ✓ |
| 041 | ✓ | — | Byte-level PNG checks (TEST-SEAMS S5) | S5 | ✓ |
| 042 | ◐ | "Localized geography assumptions" | A-11; no `aggregateRating` | S6 | ✓ |
| 043 | ✓ | — | Must include the A-02 formula and the AM-07 label meanings | S8 | ✓ |
| 044 | ◐ | `/launch` vs `/press` | `/press` only (AM-12) | S8 | ✓ |
| 045 | ✓ | — | JS-disabled e2e on `/`, `/explore`, profile | S7 | ✓ |
| 046 | ✓ | — | Caps: `pageSize ≤ 50`, `q ≤ 100` chars, bbox ≤ 3° × 3°, ≤ 500 points then aggregates, radius ≤ 50 km | S1 | ✓ |
| 047 | ✓ | — | Adapters with fake failure modes; public search uses no external geocoder | S7 | ✓ |
| 048 | ✓ | — | Cache-tag invalidation via an adapter that records calls in tests | S6 | ✓ |
| 049 | ✓ | — | Public projection views; anon role can read only those | S4, S6 | ✓ |
| 050 | ◐ | Docker prerequisite; CI needs a remote; demo guard | G-16; document Docker; CI workflow written but runs only once a remote exists (blocked) | S8 | ✓ local · CI blocked |

## 7. Scenario coverage (spec §8)

| # | Scenario | FRs | Seams |
|---|---|---|---|
| 1 | Ghent + offset → shop → safe website | 006, 007, 013, 014 | S1, S7 |
| 2 | Phone map/list toggle + in-house + refresh restores state | 005, 007, 008 | S1, S7 (needs A-01, A-04) |
| 3 | Duplicate nomination detected; nothing public before approval | 020, 022 | S2 |
| 4 | Malicious correction → public unchanged + audit | 021, 035, 049 | S2, S4 |
| 5 | Unauthorised edit via direct API rejected | 024, 026, 049 | S4 |
| 6 | Claim → approve → owner edit → truthful labels | 025, 026, 029 | S3 |
| 7 | Suppress → gone from API/sitemap/page/OG | 019, 048, 049 | S6 |
| 8 | OG image + 1080×1350 export with accurate data + maker credit | 017, 018, 040, 041 | S5 |
| 9 | Tiles down → list still works | 010, 047 | S7 |
| 10 | A11y desktop/mobile + keyboard filters | 004 | S7 |
| 11 | Media type/size/rights; rejected never public | 016, 034 | S5 |
| 12 | No optional cookies without consent; PREPTA never forces opt-in | 033 (+G-03), 031 | S9 |
| 13 | Reproducible local install | 050 | S8 |

Scenarios 1, 2 and 7 also double as the first demo milestones (`IMPLEMENTATION-PATH.md`).

## 8. Amendments: AM-01…AM-15 + FR-051…054 approved (DP-AM) and applied 2026-10-29 as spec v1.1. AM-16/AM-17 still need approval.

These are applied to `docs/01-PRODUCT-SPEC.md` only after you approve them (DECISION-PACK DP-AM). Each applied amendment gets an entry in `docs/DECISIONS.md`. AM-10 and AM-14 also get ADRs.

- **AM-01 (FR-007):** append the A-01 rule verbatim.
- **AM-02 (FR-011):** append the A-02 formula. Add: "The ranking inputs list is exhaustive; adding an input requires an ADR."
- **AM-03 (FR-012/008):** append the A-04 rounding/no-logging rule.
- **AM-04 (FR-019):** append the A-05 matrix and G-06 slug history.
- **AM-05 (FR-021):** add request types per G-02 (or adopt FR-052).
- **AM-06 (FR-026):** replace "harmless updates may be auto-published only after policy signoff" with "In the MVP every owner edit is a reviewed proposal. Auto-publishing requires a signed-off field allowlist recorded in an ADR."
- **AM-07 (§6 + FR-029):** replace the label bullets with this table (internal field renamed `evidence_level` per CONSISTENCY-AUDIT K-05).

| Internal value | Public label | Tooltip (what was checked) |
|---|---|---|
| `evidence_level=editor_verified` | **Editor checked · {date}** | An editor reviewed documented evidence for this capability on {date}. Not a quality guarantee. |
| `evidence_level=owner_declared` | **Owner reported · {date}** | The shop's representative reported this. Not independently checked. |
| `evidence_level=imported` | **Imported from {source} · {date}** | Recorded by a data source. Not checked by us. |
| `provision=in_house` / `outsourced` / `unknown` | **In-house** / **Outsourced** / **Not confirmed** | Where production happens, as reported. |
| `claim_status=approved` | **Owner claimed · since {date}** | An editor approved this account's association with the business. Not a seal of quality or capability. |
| (count) | **Capabilities reviewed: {n} of {m}** | How many listed capabilities an editor has checked. |

- **AM-08 (FR-030, §2):** "Sponsor link" → "Maker link". "transparent sponsor credit" → "transparent maker credit".
- **AM-09 (FR-033):** "Any PREPTA referral events **and all site analytics** are privacy-safe and aggregate by default; no non-essential cookies without consent."
- **AM-10 (FR-037):** "Taxonomy definitions (ids, labels, aliases incl. NL/FR, descriptions, sort, active) and editorial copy are canonical in version-controlled files under `content/` and synced to the database by a tested script; business records live in the database."
- **AM-11 (FR-039):** append the A-06 thresholds and the G-05 gazetteer dependency.
- **AM-12 (FR-044):** "`/press`" (drop "`/launch` or").
- **AM-13 (§6):** "`Owner confirmed`" → "`Owner reported`"; "`Editorially checked`" → "`Editor checked`"; "`Business claimed`" → "`Owner claimed`".
- **AM-14 (02 tokens):** add `--vermillion-ink #C2381F` (dark `#FF7A60`), restrict `--vermillion` to graphics and ≥ 24px display, and add the map tokens (if Concept A is chosen; Concept B has its own table).
- **AM-15 (03 tree):** remove `tickets/` and `decisions/` from the docs tree; reference `.scratch/` and ADR-0002.
- **New FR-051…FR-054** as in §4 (FR-055 only if counsel requires an Art. 14 flow).
- **AM-16 (FR-006), not in the DP-AM batch:** append the A-03 parser rule (place → taxonomy alias → text, shown as removable chips; NL/FR aliases). Needs your approval.
- **AM-17 (FR-020), not in the DP-AM batch:** "name, city, and a public URL **or** a short note on how you know the shop; optional context" (A-09). Needs your approval.

The G-items marked "Amend FR-0xx" in §4 carry no amendment text here. The spec consistency pass resolves them when the amendments are applied.

## 9. Deliberately unchanged

- Stack (Next.js, Supabase, MapLibre). Supabase's local stack (Postgres/PostGIS, Auth, Storage, local mail inbox) is the strongest way to satisfy "testable without vendor keys". Docker 29.7.2 is available on this machine.
- English-first UI (D-005). Search aliases cover NL/FR queries without translating the UI.
- Belgium pilot, manual moderation of claims, no pay-to-rank, no scraping, MUST scope as written.
