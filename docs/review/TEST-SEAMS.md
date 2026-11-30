# Test Seams — Print Shop Atlas

**Date:** 2026-10-29 · **Status:** Proposed. Agree before `/to-tickets`, then preserve (spec §8).
**Principle:** test observable behaviour at a few deep boundaries.
- Use the real Postgres/PostGIS and Better Auth on the local Docker stack (ADR-0008); media storage is chosen with ticket 54.
- Mock only true externals: tile provider, SMTP provider, clock.
- No tests of private helpers, no whole-page HTML snapshots, no tautologies.

## 0. Ground rules

| Rule | How |
|---|---|
| Deterministic data | Fixed fixture UUIDs and coordinates designed so exact fixtures never tie on distance. City-level fixtures in the same place tie on ranking distance and resolve by name, then `id`. The `Clock` is injected (`2026-10-29T10:00:00Z` in tests). Ranking always ends in an `id` tie-breaker. |
| Deterministic DB | `pnpm db:reset` (migrations, demo seed, taxonomy sync) once per integration suite. Tests that mutate create their own rows (fixture-ID prefix `T-`) or run inside a SQL transaction where the seam is SQL-level. |
| No ambient network | Playwright aborts every non-localhost request except the configured tile host (which can also be aborted). Vitest has no network adapter unless a test injects a fake. |
| Labelled fixtures only | Every fixture shop: `is_demo=true`, name starts with `Demo`, website `https://<slug>.example`, email `*@demo.example`. Never real businesses. |
| Evidence | Each FR ticket links its test file(s). `docs/STATUS.md` records the command and exit code that actually ran. |

## 1. Seam map

| Seam | Boundary (one deep module each) | FRs | Test kind | Without vendor keys? |
|---|---|---|---|---|
| **S1 Discovery** | `lib/discovery`: `parseQuery(params) → {query, warnings}`, `serializeQuery(query)`, `searchShops(query) → {items, total, cursor, aggregates?}` | 005–011, 032, 046, **054** (place parsing) | unit (parse) + integration (DB) | ✓ |
| **S2 Listing workflow** | `lib/listings`: `submitNomination`, `submitCorrection`, `decideSubmission`, `publish`, `suppress`, `restore`, `merge` | 013, 019–023, 034–035, 038, **052** | integration | ✓ |
| **S3 Claim & owner workflow** | `lib/claims`: `requestClaim`, `decideClaim`, `proposeEdit`, `decideProposal`, `unclaim` | 024–029, 031 | integration | ✓ (local inbox) |
| **S4 Authorization boundary** | Postgres RLS + public projection views + server actions, called through the login roles (atlas_public, atlas_app) and with real Better Auth sessions for stranger / owner / editors (editor with and without MFA) | 024, 026, 049, **053** | integration (supabase-js with real JWTs) | ✓ |
| **S5 Media & export** | `lib/media`: `ingestUpload`, `decideMedia`, `renderShareAsset(template, shopId, format)`, the `opengraph-image` routes (outside `/api` so robots never blocks them; `.scratch/atlas-v1/spec.md` §9) | 016–018, 027, 040–041 | integration + byte-level checks | ✓ |
| **S6 Public surface & SEO** | HTTP against `next start`: profile, places, capabilities, sitemap, robots, JSON-LD, redirects, cache-invalidation adapter | 001, 003, 014–015, 019, 029, 039, 042, 045, 048–049 | integration (HTTP) | ✓ |
| **S7 Browser journeys** | Playwright: desktop 1440×900, mobile 390×844 and 360×780, reduced motion, JS disabled, tiles aborted | 001–013, 045, 047 | e2e + axe | ✓ |
| **S8 Content & config** | `content:sync`, PREPTA config gate, demo-mode guard, local install | 003, 030–031, 037, 043–044, 050 | integration + CI script | ✓ (CI runner blocked until a remote exists) |
| **S9 Privacy & analytics** | `recordEvent`, logger adapter, retention `purge(clock)`, export allowlists, cookies | 012, 023, 028, 032–033 (+ FR-051) | integration + e2e | ✓ |
| **S10 Import** | `lib/imports`: `previewImport(csv, mapping)`, `approveImport`, `rollbackImport` | 036 | integration | ✓ |
| **S11 Mail** | `MailTransport` contract: `SmtpTransport` against the local stack's Mailpit SMTP (ticket 66; `LocalInbox`, its HTTP API sender, before) and `FakeTransport` (fail modes) | 023–025 | contract + e2e | ✓ (real SMTP is staging-only) |

## 2. Fixture set — `fixtures/demo/` (labelled synthetic)

Users: `U-ADMIN` (admin), `U-EDITOR` (editor), `U-OWNER1` (owns D01), `U-OWNER2` (owns D05), `U-STRANGER` (authenticated, no memberships), plus anon.

| ID | Shop (all `Demo …`, `is_demo=true`) | Purpose |
|---|---|---|
| D01 | Demo Print House 01, Ghent. Offset sheetfed in-house (editor checked 2026-09-03); digital in-house, binding in-house, foil outsourced (owner reported 2026-10-12); die cutting unknown (imported 2026-08-01). Claimed 2026-08-14. | Evidence and provision variety; claimed; ranking anchor |
| D02 | Demo Riso Studio 02, Ghent. Risograph + screen print in-house (owner reported). Claimed. | Process facets |
| D03 | Demo Offset Works 03, Ghent. Offset sheetfed **outsourced** (imported). Client type `trade` (imported, ticket 62). | Excluded by in-house; serves the trade |
| D04 | Demo Large Format 04, Ghent. Large format in-house (imported); UV print **unknown**. | Unknown provision |
| D05 | Demo Letterpress 05, Ghent. Letterpress in-house (editor checked 2026-09-10); foil + emboss in-house (owner reported). Claimed. | Finishing facets |
| D06 | Demo Packaging 06, Ghent. Flexography in-house (imported). | Packaging products |
| D07 | Demo Copy Shop 07, Ghent. Digital in-house (imported). | Digital OR offset |
| D08 | Demo Screen Print 08, Ghent. Screen print in-house; DTF outsourced (owner reported). Claimed. | Mixed provision |
| D09 | Demo Print Hub 09, Ghent. Digital in-house; large format outsourced (owner reported). Client type `trade` (owner reported, ticket 62). Claimed. | Digital in-house; serves the trade |
| D10 | Demo Quick Print 10, Ghent. Digital **unknown** (imported). `location_precision=city`. | Excluded by in-house; included without it; approximate-marker rendering (FR-014) |
| D11 | Demo Imprimerie 11, Liège 4000, alias "Démo Imprimerie" | Accent folding, other region |
| D12 | Demo Drukkerij 12, Antwerp 2000, screen print in-house | NL taxonomy alias ("zeefdruk") and place alias ("Antwerpen") |
| D13 | Demo Brussels Print 13, Brussels 1000 | Bilingual place aliases (Bruxelles/Brussel) |
| D14 | Demo Home Studio 14, Ghent, `location_precision=city` | No exact coordinates in any public payload |
| D15 | Demo Suppressed 15, Ghent, offset in-house editor checked | **Must never appear publicly** |
| D16 | Demo Archived 16 | 410 |
| D17 | Demo Draft 17 | Never public |
| D18, D19 | Demo Twin 18/19, identical coordinates | Co-located cluster at max zoom |
| D20 | Demo Merged 20 (merged into D01) | 308 redirect, slug history |
| D21 | Demo Proximity 21, Ghent, point 80 m from D01, different name and domain | Proximity duplicate signal (FR-022) |
| D22 | Demo Print House 01 (NL), Rotterdam, same normalised name as D01, `country=NL`, unpublished fixture | Country signal: **not** a duplicate of D01 |
| D23 | Demo Rights 23, Ghent. One media asset with rights fields incomplete; one approved with `allowed_uses=[profile]` only. | Media rights gates (scenario 11, FR-016/018) |
| D24 | Demo Contested 24 with two pending claims (U-STRANGER and a second test user) | Competing claims |

Submissions:
- `N-DUP`: "Demo Print House 01 BV", `https://www.demo-print-house-01.example/`. Expected to dedupe against D01.
- `C-XSS`: a correction on D02 with website `javascript:alert(1)` and description `<script>alert(1)</script>`.

Media:
- `M-OK.jpg`: rights complete, with GPS EXIF.
- `M-FAKE.png`: HTML bytes.
- `M-BIG.jpg`: 12 MB.
- `M-ANIM.gif`.

Import:
- `import/valid.csv`: 6 rows.
- `import/invalid.csv`: missing name, bad URL, swapped lat/lng, out-of-Belgium point, formula cell `=HYPERLINK(...)`.

Ghent coordinates are placed so the exact-shop distance order from the Ghent reference point is D01 < D07 < D09 < D03, all within 2.5 km. D01–D13 are `exact` with synthetic points, labelled as demo positions. D10 and D14 are `city`. Fixture land areas (documented fixture values; production uses the licensed gazetteer): Ghent 156 km² (R ≈ 7.05 km), Antwerp 204 km², Brussels 32.6 km², Liège 69 km².

## 3. Assertions per seam (success **and** failure)

### S1 Discovery
- `searchShops({place:'ghent', process:['offset_sheetfed','digital']})` → exact shops in order `D01, D07, D09, D03`, `total=5` (scenario 1, FR-007/011). D10 is city precision: ranking distance = R·f(0) = 7.05 × 2/3 ≈ 4.70 km (ADR-0005), so it sorts **after** the four exact shops. Full order `[D01, D07, D09, D03, D10]`.
- Same query with `inHouse:true` → `[D01, D07, D09]` (A-01).
- *Ticket 62:* `{place:'ghent', trade:true}` (`trade=1`, "Serves the trade (as reported)") → `[D09, D03]`, in the unfiltered order; with `process:['digital']` → `[D09]`; with `inHouse:true` → `[D09]`. A client type never counts as an in-house capability, whatever provision its row carries, an inactive client type filters nothing in, and the switch is offered only while the term is active and a published listing reports it (`tests/integration/discovery.test.ts`, `tests/e2e/filters.spec.ts`).
- `{place:'ghent', inHouse:true}` (no capability selected) → every result has ≥ 1 `in_house` capability. D10 (only `unknown`) and D03 (only `outsourced`) are excluded.
- For **every** query in the S1 table, D15, D16, D17 and D20 never appear (FR-049).
- Place-search scope (ticket 89, D-045): `?place=ghent` reaches the 14 Ghent shops (15 km), 60 km adds D13 and D12, everywhere adds D11; `search_scope_counts` gives the same count as the list at every step, including just short of and just inside a shop's ranking distance (exact D13 from Ghent, city-level D14 from Brussels); a place's own shops are always in; a city-level stored point never decides inclusion; every step keeps the unscoped order (`tests/integration/discovery.test.ts`, `tests/e2e/explore.spec.ts`).
- Ranking invariance: approving a claim on D07, adding approved media to D10, or adding 5 owner-declared capabilities to D03 leaves the order unchanged (FR-011/032).
- The ranking function's source view exposes **exactly** the allowlisted columns. The assertion on its column list proves claim, media, completeness and commercial columns cannot be ranking inputs (FR-011, CONSISTENCY-AUDIT K-06).
- `bbox=[3.65,51.00,3.80,51.10]` (lng,lat order) returns Ghent shops and no Liège ones. A swapped-order bbox returns 0 rows. This is the regression test for PostGIS axis order.
- Keyset pagination with `pageSize:2` → pages concatenate to the full list with no duplicates or skips.
- Limits → `400` with a field message:
  - `pageSize:51`
  - `q` of 101 chars
  - a 10°×10° bbox
  - `radiusKm:80`
  - an unknown facet value
- More than 500 points in the bbox → the response has `aggregates` (grid cells with real counts), not points.
- *Ticket 15 (2026-11-07):* the bbox, keyset and limit cases above run in `tests/integration/discovery.test.ts` ("Pages, sort and box") and over HTTP in `tests/e2e/api.spec.ts`, with Explore's sort and pages in `tests/e2e/pages.spec.ts`. The API's place parameter is `place`; text `q` arrives with ticket 12 (until then `q` is an unsupported parameter, so 400), facets with 13, and aggregates with 72. Keyset pages also stay non-overlapping when listings are suppressed between two pages.
- *Ticket 13 (2026-11-07):* the filter cases above (scenario 1, in-house on offset, in-house with no capability, Process AND Finishing, inactive terms, regions, scope counts under filters, filters never reorder) in `tests/integration/discovery.test.ts` ("Filters"), the link contract in `tests/unit/discovery-query.test.ts` (a group id or a member term id, as `process=offset_sheetfed` above; canonical order), and J2 on desktop and on a phone (with reload, Back and pill removal), the GET form without JavaScript, the phone sheet's live count, the keyboard path and counts equal to cards in `tests/e2e/filters.spec.ts`; the API's filters in `tests/e2e/api.spec.ts`.
- `parseQuery` on a malformed URL (`process=offset_sheetfed&process=<script>&inHouse=maybe&bbox=a,b`) → `{process:['offset_sheetfed']}` plus 3 warnings. It never throws.
- Table-driven round trip: `parseQuery(serializeQuery(q))` equals `q` for 25 representative queries.
- Parser cases (AM-16):
  - `"zeefdruk antwerpen"` → `place=antwerp, process=[screen_print]`
  - `"sérigraphie liège"` → `place=liege, process=[screen_print]`
  - `"riso"` / `"risografie"` → `process=[risograph]`
  - `"foil gent"` → `finishing=[foil], place=ghent`
  - `"9000"` → `place=ghent`
  - `"demo print house"` → text only
  - an unrecognised word → text search + suggestions, never a 0-result dead end
- AM-16 never upgrades evidence: a query for `foil` returns D01 with its foil row still `Outsourced · Owner reported`. Filtering does not change labels.
- **D-028 / ADR-0005:**
  - The ranking-distance SQL function matches the oracle table from `docs/review/tools/expected-distance.py` at u = 0, 1, 3 (within 0.1%).
  - `places.land_area_km2 > 0` is enforced; a city-level listing on a place without area is rejected.
  - D14 and D10 (same place, same distance) resolve by name: D14 "Demo Home Studio 14" before D10.
  - A `hidden` listing ranks by the same model and has no marker or coordinates in any payload.
  - **Viewport threshold (confirmed 2026-10-30):** D10 is in a bbox result only while its reference point is inside the bbox and the bbox area is ≥ 25% of Ghent's land area (156 km² → 39 km²). Cases:
    - a 50 km² bbox around the reference point includes D10;
    - a 30 km² bbox excludes D10, and the response carries `cityLevelOutside: [{place: ghent, count: 1}]` so the UI can show the note;
    - a 50 km² bbox that does not contain the reference point excludes D10.
    - *Ticket 20 (2026-11-07):* these cases in `tests/integration/discovery.test.ts` ("Results in a view"); the page's note row and Zoom out, the empty view, panning with Back and Forward, and the follow toggle in `tests/e2e/map-results.spec.ts`. The note's counts and the API's `cityLevelOutside` come from `search_view_city_level` (per place, under the same filters); the API case is in `tests/e2e/api.spec.ts`.
  - **Zoom transitions:** zooming in past the threshold removes D10 from the "in this view" count and shows the note. The note's Zoom out restores D10 in one step, and the count equals the listed cards before and after.
  - **Consistent search:** a place or text search without a bbox (`?q=Ghent`) returns D10 at every zoom, in the same order as the map and list endpoints. On phones, a new search, a `select=D10` link or picking D10 frames the map so D10 is included.
  - The radius facet compares the ranking distance.
  - **Perturbation test:** moving D10's private stored point changes no public output (order, markers, clusters, API payloads).
  - Map and list endpoints return the same order.
  - D10 payloads carry only the place reference point and `approximate: true`. The displayed distance equals the ranking distance ("≈ 4.7 km · approximate (city-level location)"), so displayed numbers are in sort order.

### S2 Listing workflow
- `submitNomination(valid)` → `status=pending`, an audit event `submission.created`, and it is absent from S1 and S6 (scenario 3).
- `N-DUP` → `duplicateCandidates=[D01]` with reasons `website_domain` and `normalized_name`. Still `pending` (human decides).
- A nomination at D21's point with a new name → `duplicateCandidates` includes D01 with reason `proximity` (≤ 150 m when coordinates exist; same postal code when only a city is given; a CSV batch uses the website, the name and 150 m, not the postal code: ticket 52, migration 0034).
- A nomination named like D01 but `country=NL` → D22 is a candidate, **D01 is not** (the country signal filters).
- The 6th nomination from the same IP-hash within an hour → `429` with a human-readable cooldown.
- AM-17:
  - a duplicate hint only ever names **published** listings; a nomination resembling a pending or suppressed record shows no hint (FR-049);
  - a nomination without a URL but with identifying details → `pending`;
  - without either → a validation error;
  - submitter notes and email never appear in any public payload, page, OG or sitemap.
- `C-XSS` → the website is rejected (`must be http(s)`). The description is stored as text. The public profile is byte-identical before and after. Audit event recorded (scenario 4).
- `decideSubmission` by `U-STRANGER` → `Forbidden`. By `U-EDITOR` → applied, a `shop_revisions` row with before/after, and an audit event.
- *Ticket 32 (2026-11-07):* `decideSubmission`, `staffNominations` and `liveNotices` (`lib/listings.ts`, migration 0012) in `tests/integration/nomination-review.test.ts`: an approval makes a private, city-level draft with no point, absent from `public_shops` and the search, with actor, time, reason and one audit event (`db_role` `nomination_reviewer`, the note left out); a rejection needs a reason, returns the consenting address, and its mail carries the reason only; a stranger and an editor without a step-up are refused, and the app role cannot update submissions, read consents or insert shops; two editors at once make one decision; a taken slug is numbered on; the queue never carries an address; "profile live" is returned once, after publishing. The editor journey with the real mails is `tests/e2e/nomination-publishing.spec.ts` (the `publishing` project). No `shop_revisions` row: an approval creates a listing rather than changing one; revision history arrives with corrections (38).
- `merge(D20 → D01)` → `GET /shops/demo-merged-20` is `308` to `/shops/demo-print-house-01`, and memberships/capabilities are moved with provenance kept.
- `suppress(D01)` with reason → see S6 (the effects are tested where they're observable).
- *Ticket 47 (2026-11-09):* removal and privacy requests in `tests/integration/removal.test.ts` (D2): a request needs an address and a reason; it is filed with the address, a due date one month out set by the database and an acknowledgement; it comes first in the queue with its due date and without its address; the publishing service's suppression plus `markSuppressed` makes the listing answer like an unknown slug; the decision notice gets the reason and never the internal note; the app role can set no due date and read no address. Over HTTP: `tests/e2e/removal.spec.ts` (two interactions from a profile, the footer's `/removal`, every project) and `tests/e2e/removal-publishing.spec.ts` (scenario 15 end to end, the 404 identical to a never-existing slug, `publishing`).
- *D-068 (2026-11-14):* `tests/integration/privacy-lock.test.ts` (an ordinary suppression restored as before; a waiting request holds a manual restore and its own rejection restores the listing it hid; two editors deciding one request at once: one decision counts and the listing follows it; an approved removal refuses the restore to editors and admins, a merge into it and an import row that may be it, until an admin's documented review (editors refused, a short reason refused), which publishes nothing; an erased detail stays off a republished listing, its history and an owner's proposal; the trail holds no removed value); `tests/integration/removal.test.ts` (the restore after an approval refused, then allowed after the review); `tests/e2e/removal-publishing.spec.ts` (no Restore on the listing's page, the review form for admins only, the profile still 404 after the review, then 200 after the restore: the cache follows at once).
- *Ticket 25 (2026-11-07):* publish, suppress and restore are one `changeStatus` (the next status per `NEXT_STATUS`), with `setPrecision` (`lib/listings.ts`), in `tests/integration/listings.test.ts`: transitions, reasons, the exact-without-a-point refusal, refusals for a stranger, an editor without a step-up, an expired or 13-hour-old session, another account's session, an unregistered factor and the app role holding a step-up's ids, the public and app roles' direct writes, two editors at once (one change, one event), the suppression reason surviving a precision change, precision to city removing the stored point from every public answer and from the ranking; `tests/unit/listing-actions.test.ts` for the Server Action (refusal before reading the form, the tags it expires: `shop:<id>` and `shops:list`, none when not done); `db/tests/listing_publisher.test.sql` for the owner role's columns; over HTTP in `tests/e2e/publishing.spec.ts` (D17 published, D01 suppressed with the same 404 as an unknown slug and restored, a cached profile following a precision change at once, the audit trail), run last as its own Playwright project.

### S3 Claim & owner workflow
- `requestClaim(U-STRANGER, D10, evidence)` → `pending`. The profile does not show "Owner claimed".
- An email domain matching the shop domain sets `signals.emailDomainMatch=true` but **stays pending** (FR-025).
- *Ticket 33 (2026-11-07):* `requestClaim` and `ownClaim` (`lib/claims.ts`, migration 0013) in `tests/integration/claims.test.ts`: a claim on D10 is `pending`, grants no membership, leaves `public_shops` byte-identical and logs `claim.requested` without the notes; the account at D10's website host gets `domain_email=true` and stays pending, while the box ticked from another address, or a callback to a number not on record, records `false`; two accounts' claims each show `competing`, never the other's claim or id; claimed (D01), draft (D17) and unknown listings are `unavailable`; the sixth pending claim is `limited`; an expired session or another account's token is `refused`; the app role cannot insert or read claims. The journey (entry, sign-in with `next`, evidence, received, the competing notice, the profile unchanged) is `tests/e2e/claims.spec.ts`. D24's two-claim decision is ticket 39's.
- On D24, approving one claim leaves the other `needs_decision`. A second approval requires an explicit override with a reason. Exactly 1 active membership.
- *Ticket 39 (2026-11-07):* without a D24 fixture (it would change public counts), `tests/integration/claim-decisions.test.ts` makes the same case on D6: a pending claim from the shop's own domain grants nothing; approving one makes exactly one membership, the public `claim_status` and `claimed_at`, and the events `membership.granted` and `claim.approved` with the editor as actor; the competing claim answers `needs_override`, stays pending, and with an override replaces the owner (`membership.revoked`), so exactly one membership remains; a rejection on D4 keeps its reason for the claimant and never the note; strangers and editors without a step-up are refused; two editors at once make one decision. The editor journey with the real mails is `tests/e2e/claim-decisions-publishing.spec.ts` (D10, the `publishing` project).
- `U-OWNER1` proposes D01 offset `in_house → outsourced` → `pending`. After approval the label is `Owner reported`, **not** `Editor checked` (scenario 6, R-08).
- `U-OWNER2` proposes an edit on D01 → `Forbidden`.
- *Ticket 51 (2026-11-10):* `tests/integration/capability-updates.test.ts` on a listing made for the test (owned by U-OWNER1): a proposal keeps only what differs and changes nothing public; U-OWNER2 and a forged session are refused; an inactive term, a client type, an unknown provision or an evidence level as a value are refused; the app role cannot write a capability or its level (S4); after approval the rows read `owner_declared` with today's date, never `editor_verified`, with revisions and the last owner update; a rejection changes nothing; an editor's check with a public evidence link makes `editor_verified` today, a second one is a conflict, a withdrawal restores level, date and source exactly; an owner's approved change ends a check; a check names the provision seen (a changed one is a conflict) and both check and withdrawal are revisions; an unrecorded fixture check answers `unrecorded`; an author who no longer manages the listing leaves the queue and their update answers `stale`; a replaced update gets a new id, so the older page gets a conflict; a check follows its row through a merge. `tests/integration/privacy-export.test.ts` has the new `capability_updates` key. Over HTTP: `tests/e2e/capability-updates-publishing.spec.ts` (scenario 6 with the labels on the profile, the review count, the withdrawal; `publishing`).
- *Ticket 48 (2026-11-09):* `ownerShops`, `ownerClaims`, `proposeEdit` and `confirmDetails` (`lib/owners.ts`, migration 0018) in `tests/integration/owners.test.ts`: U-OWNER1 sees D01 (and D07, given for the test) and nothing else, U-OWNER2 only D05, a stranger nothing; U-OWNER2, a stranger and a forged session are refused a proposal on D01 (scenario 5); a proposal leaves `public_shops` unchanged and replaces a waiting one for the same field, audited `report.proposed`; an approval publishes it as a revision with today as the last owner update; an approved phone on D07 shows with the owner's permission and removes the email stored without it (both revisions); invalid values and the `name` field are refused; a visitor's report cannot name a contact field; confirming dates the profile for the owner only; the app role writes neither. Over HTTP: `tests/e2e/dashboard.spec.ts` (the sign-in redirect, a proposal with its linked error, the 403 for another account on the page and on a direct POST, every project) and `tests/e2e/owner-publishing.spec.ts` (an owner's description published only after approval, the freshness note dated at once, the `publishing` project). The capability edit of scenario 6 is ticket 51.
- `unclaim` → the membership ends. The audit keeps a pseudonymous actor ID.
- *Ticket 49 (2026-11-09):* `unclaimShop`, `staffOwners` and `endOwnership` (migration 0019) in `tests/integration/unclaim.test.ts`: on D12 with two owners, one stepping back keeps "Owner claimed" and the last one takes it off; each claim is marked ended; `membership.revoked` and `claim.unclaimed` name the owner as actor; another account and a forged session are refused; an editor ends an ownership only with a reason (`claim.ownership_ended` with it, the editor as actor), getting the address for the notice, and a second attempt is a conflict; the app role cannot delete a membership or run the shared step. Over HTTP: `tests/e2e/unclaim-publishing.spec.ts` (`publishing`). The pseudonymous actor on account deletion is ticket 61.

### S4 Authorization boundary (scenario 5)
- anon `select` on base table `shops` → no rows / permission denied.
- anon `select` on `public_shops` → only published rows, and the **column set equals the allowlist exactly**.
- anon and signed-in `authenticated`: filters and resource embedding never return an unpublished shop or reach the listing tables; GraphQL is not enabled (pinned); no write succeeds on any table or view (ADR-0007 amendment, 2026-10-31).
- Database (pgTAP, `pnpm test:db`): RLS on every table; both projections owned by the least-privilege `projection_reader` with `security_barrier`; the exact readable-column allowlist per role; draft, pending, suppressed and archived shops hidden; a filterless or `location`-selecting view cannot widen a projection; new tables and functions start with no grant.
- `U-STRANGER` `update shops set name=… where id=D01` → denied by RLS, even with a crafted request.
- A user updating their own role or `user_metadata.role='admin'` gets no elevated access server-side.
- anon `GET` on a private evidence object → denied. Public bucket objects exist only for approved media.
- A build-artifact scan finds **no** service-role key in `.next/static/**`.

### S5 Media & export (scenarios 8, 11)
- Uploads that fail with a typed error:
  - `M-FAKE.png` → `unsupported_type` (magic bytes)
  - `M-BIG.jpg` → `too_large`
  - `M-ANIM.gif` → `animated_not_allowed`
- `M-OK.jpg` → the stored derivative has **no GPS EXIF tags** (parsed).
- Pending or rejected media: no object in the public bucket; the profile renders the branded placeholder.
- D23 media with incomplete rights fields → `decideMedia(approve)` fails with `rights_incomplete`. *(Ticket 50: `tests/integration/media.test.ts` makes such a record on D09 rather than seeding one: a seeded record would need a file in every local store.)*
- D23 media with `allowed_uses=[profile]` appears on the profile, but `renderShareAsset` omits it (text-only card). Its render model contains no media reference.
- `renderShareAsset('ig_cover_4x5', D01, 'png')`:
  - Bytes start `89 50 4E 47 0D 0A 1A 0A`; IHDR = **1080×1350**; no `tEXt/iTXt/zTXt/eXIf` chunks.
  - The render model contains only allowlisted public fields, truthful labels, and the maker credit string.
- `story_9x16` → 1080×1920. `link_1200x630` → 1200×630. JPEG output: SOI `FFD8` + SOF dimensions.
- `renderShareAsset(…, D15)` → `NotFound`. the D15 profile preview image → `404`.
- Golden-image diff (pixelmatch ≤ 0.1%) is added **after** the brand is approved (fonts bundled, so deterministic).

### S6 Public surface & SEO (scenario 7)
- Unknown and unpublished listings → the same 404 body with `no-store` for every request variant (methods, RSC and prefetch headers, internal Next.js headers, draft-mode cookies, query strings, path spellings, sub-paths), and client prefetch and navigation end on the 404 page. The published listing answers 200 to page, HEAD and RSC requests. A database that refuses or hangs → generic 503 within 2 s (integration). Matrix: `docs/review/ADR-0007-SECURITY-REVIEW.md`.
- `/sitemap.xml` lists exactly the published, indexable set (no D15–D17, D20; Liège city page absent because it is below the threshold). *Tickets 30 and 40 (2026-11-07):* `tests/e2e/seo.spec.ts` and `places.spec.ts`. The Ghent city page joins the sitemap once the owner approves its intro (`content/places/be/ghent.md`, a draft until then); until then no place page is listed.
- `suppress(D01)` then:
  - `/api/shops?...` excludes D01
  - `/shops/demo-print-house-01` → `404`
  - the D01 profile preview image → `404`
  - the sitemap excludes it
  - the invalidation adapter recorded tags `shop:D01`, `shops:list`, `sitemap`
- Thresholds:
  - `/places/be/ghent` is indexable (≥ 3 shops + approved intro).
  - `/places/be/liege` → `200` + `noindex`.
  - `/places/be/nowhere` → `404`.
  - `/places/be/gent` → `308` to `/places/be/ghent`.
  - *Ticket 41 (2026-11-07):* `/capabilities/{term}` is indexable with an approved definition and ≥ 3 shops that list it in-house or outsourced ("Not confirmed" alone never counts); otherwise `noindex` and out of the sitemap. An inactive term (`risograph`), an unknown term, a product or a wrong-case slug → `404`; a failed check → `503`. Each card leads with the page's capability and its provision. `tests/e2e/capabilities.spec.ts`, `tests/integration/list-pages.test.ts`, `tests/unit/list-pages.test.ts`. No definition is approved yet (D-035), so no capability page is indexable.
- Profile JSON-LD: `@type=LocalBusiness`, no `aggregateRating`, no `telephone` when not public. D14 has no `geo`.
- `robots.txt` disallows `/admin`, `/dashboard`, `/api`, `/report`.
- Temporary suppression from a `removal_privacy` request (FR-052) makes the profile return the same 404 as a never-existing slug. Its historical slugs return 404, never a 308 (FR-019).
- *Ticket 31 (2026-11-10):* the fixtures carry D01's past slug `demo-print-house-one` (308 to D01), D20 merged into D01 (308), D16 archived with its past slug `demo-archived-old-16` (410, no name) and D15's past slug `demo-suppressed-old-15` (the 404 of an unknown slug); D16 and D20 were published once (catalogue numbers). `tests/integration/listing-history.test.ts` (the resolver on every fixture; renames with history, numbering past another listing's past slug, a slug back; merges moving capability rows and owners with their evidence, waiting on claims and different owners, refusing a suppressed duplicate, the listing itself, an archived or unknown one; a never-published duplicate staying the 404; a merged duplicate answering as its canonical listing (the 404 while it is suppressed, the 410 once it closes); no chains; a suppressed closed listing restored to closed; closing and merging waiting for an open removal request, and a removal request hiding a closed listing; closing to the 410, then suppression to the 404; staff only), `tests/e2e/listing-history.spec.ts` (the HTTP answers, the gone page's axe and widths) and `tests/e2e/listing-history-publishing.spec.ts` (an editor renames, merges and closes through /admin/listings).

### S7 Browser journeys
| Journey | Viewport/project | Pass condition |
|---|---|---|
| J1 Ghent → offset → profile → website | desktop, mobile | Link `href=https://demo-print-house-01.example`, `target=_blank`, `rel` contains `noopener` and `noreferrer` |
| J2 map/list toggle + in-house + reload | mobile 390 | URL params and result IDs are identical after reload, `view=list` restored (scenario 2) |
| J3 tiles aborted | desktop, mobile | Banner "Map unavailable — the list still works"; the list filters; the profile opens (scenario 9) |
| J4 JS disabled | desktop | `/explore?place=ghent&process=offset_sheetfed` HTML lists D01, D03; the GET form submits |
| J5 keyboard only | desktop | Skip link → search → filters → first card → profile → website, each with a visible focus indicator (computed outline ≥ 2px) |
| J6 axe | all | 0 serious/critical violations on `/`, `/explore`, profile, `/add-shop`, `/about`, `/methodology` |
| J7 no cookies / no third parties | desktop | `context.cookies()` is empty after visiting public routes; every request origin is in the allowlist (scenario 12) |
| J8 attribution + maker credit | 360, 1440 | Map attribution visible; the maker credit is visible on home, footer, about, methodology, **privacy** and press (spec §0.2). The canonical string is "A project by PREPTA" (ADR-0003). |
| J9 reduced motion | desktop | No CSS animations/transitions longer than 0.01s on markers, sheets or skeletons |
| J10 map-first phone (D-026, D-031) | 320/360/375/390/430, 375×560, landscape 844×390 / 667×375 / 740×360, safe-area test hook | Portrait opens on the map with the sheet at half, also at short heights. Map band at half: ≥ 45% of the screen at 812px tall and up, ≥ 40% at 700px tall and below. Landscape uses the side panel (D-031):
- it triggers on landscape orientation with height ≤ 500px; short portrait keeps the sheet;
- the map is ≥ 60% of the content width where feasible;
- the header is compact, with search and filters in one row;
- the `Map | List` switch can expand either view;
- the panel scrolls independently without moving the map;
- no control, card or navigation overlaps another;
- rotation keeps the map position, selection, filters and query;
- when both panels can't stay usable, accessible full-map and full-list views take over.

The layout is validated in browser renders at 844×390, 667×375 and 740×360. The selected card offers View profile, plus a separate website action when a verified website exists (release-critical). Real iOS and Android browsers are checked before launch, with observed limitations recorded. Drag, flick, handle tap and arrow keys reach all three snaps. The `Map | List` switch keeps query, filters, selection and camera. Map controls stay above the sheet at every snap and cover no marker in the default framings. A drag on any part of the sheet never scrolls the page. At half the map band (below the search overlay, above the sheet) is ≥ 40% of the screen at 320×568 and 375×560. Gesture tests also run on real devices. Scrolling the list doesn't move the map centre. Marker tap scrolls its card into view; card tap highlights the marker. Controls never sit under the sheet. Switching view keeps URL state and the map instance (no re-init). Session restores the view unless the URL sets it. Loading, empty, map-failure and results-fetch-error states render. Phone keyboard and screen-reader order: search → filters → view switch → results → map. |

### S8 Content & config
- `content:sync` is idempotent (run twice → no diff), IDs are stable, and an unknown YAML key fails with a message. Also (ticket 03): an active term without an approved definition fails outside demo mode; a term removed from `content/` fails (ids are permanent); a renamed label reaches the profile through `public_shop_capabilities`; a failed sync writes nothing.
- The press kit and the community-post templates (`content/press/*.md`) contain the maker disclosure sentence. Reddit templates also contain the first-person affiliation line from `docs/04` (R-21).
- PREPTA panel:
  - Env unset → absent.
  - Env set to the **test-only** `https://prepta.example` + approved content → present with the label "Provided by PREPTA".
  - Approved content missing → absent.
- `DEMO_MODE=true` with a production env → build/start exits non-zero with a clear message (G-16).
- Clean-checkout install script → exit 0 (scenario 13).
- The role-grant CLI (FR-053) grants and revokes `editor`/`admin` through its privileged connection. The same change attempted with the app's database roles fails on grants.
- The gazetteer seed (FR-054) records its source, licence, version, reference point and land area (> 0). A taxonomy/place alias collision fails `content:sync`.
- `/methodology` contains the ranking formula (FR-011), the precision-aware distance explanation and its limitations (D-028, ADR-0005).

### S9 Privacy & analytics
- `recordEvent('search_performed', {resultCount, hasQuery})` → a daily aggregate counter. Passing a raw `query` or `lat` is a type error and is dropped at runtime.
- *Ticket 44 (2026-11-08):* `recordEvent(db, event, dimension)` with the dimensions of docs/04 "Measurement definitions" (`results`/`none` stands in for `resultCount`, and a query is never an argument), in `tests/integration/activity.test.ts`: the table's only columns are day, event, dimension and count; a query, a place or coordinates are dropped by the app and refused by the database; only stepped-up staff read the counts; the app role reaches the table only through the functions. J7 and the beacon's payloads in `tests/e2e/activity.spec.ts`; the admin view's day row, previous week and north star in `tests/e2e/admin.spec.ts`.
- "Use my location" with Playwright geolocation: the URL anchor is rounded to 2 decimals; the captured logger has no coordinates.
- `purge(clock)`:
  - +25h deletes abuse fingerprints.
  - +91d after a decision deletes claim evidence objects.
  - Audit rows survive with pseudonymous IDs (FR-051).
- Every admin export's column set ⊆ the allowlist (no emails; R-15).
- The owner-panel PREPTA link `href` carries only the documented static UTM parameters, with no user, shop or session identifiers (FR-033, K-12).

### S10 Import
- Dry run → a preview with row-level results and **zero writes** (row counts unchanged).
- `invalid.csv` → per-row errors: missing name, bad URL, postal code not matching the place, swapped coordinates detected, point outside the coverage countries (pilot: BE polygon). The formula cell is stored as text (FR-036, FR-054). *(Ticket 52: shown as text, never run, and the row refused, so no formula-led value is stored; 57 never stages it.)*
- *Geo-expansion 01 (ADR-0012 §4, §6):* a row whose point is outside its country's polygon but within the 2 km tolerance (Wattrelos for Ghent), or whose postal code a `review` country's gazetteer does not confirm, is imported with a **warning** the editor sees, never a problem; a `format` country checks the format only, and a `none` country refuses any code (`tests/integration/country-rules.test.ts`).
- Approve → each created shop has a `source_id` with licence and attribution.
- Rollback → untouched never-published drafts are deleted and untouched published listings suppressed (D-063, approved 2026-11-12, ADR-0010); claimed, edited, referenced or erased-from listings are left as they are and named under the batch; a second rollback returns the first's record; the record keeps ids and counts only.
- Possible duplicates → a row like a listing or an earlier row of the file is imported only with the editor's decision (another location, a different business), made on what the preview showed; otherwise skipped as a duplicate, or as stale when the atlas or the file now shows more (ticket 95, D-065). A row the editor skipped stays skipped. An approval sent twice, even at once, is applied once; one sent again after its batch was rolled back is refused until the file is checked again; one with columns other than the checked ones needs a new check.

### S11 Mail
- Contract suite runs against `SmtpTransport` (Mailpit's SMTP port) and `FakeTransport`.
- With `FakeTransport(fail)`: the claim UI says the email could not be sent and **does not** mark it sent.
- Magic-link e2e: request → read the latest message from the local mail catcher's HTTP API (Mailpit's HTTP API, `tests/e2e/mail.ts`) → open the link → signed in.

### FR-051 … FR-054 (spec v1.1)
The binding acceptance criteria are in `docs/01-PRODUCT-SPEC.md` §4.10. Seams:
- **FR-051:** S9 `purge(clock)`.
- **FR-052:** S2 request types and priority queue; S6 identical 404 under temporary suppression.
- **FR-053:** S4 MFA assurance and DB-privilege test on role assignments; S8 role-grant CLI.
- **FR-054:** S1 parser table (`Gand`/`9000` → ghent); S8 gazetteer seed and alias-collision check; S10 import rejects postal mismatch, points outside the coverage countries (pilot: BE polygon) and swapped coordinates. *Geo-expansion 01 (D-084):* the postal rule and the publication authorization come from each country's row (`tests/integration/country-rules.test.ts`; publishing under `closed`, `test` and `public`: `tests/integration/listings.test.ts`).

Spec scenarios 14–17 are their end-to-end evidence.

## 4. Local vs staging-only

| Verifiable locally (no keys) | Staging/production only (marked **blocked**) |
|---|---|
| Everything in S1–S11 against the local Docker stack (Postgres + PostGIS + pgTAP, Mailpit), `next build && next start`, Playwright with installed browsers, local mail catcher, bundled fonts, a minimal local map style | Real SMTP deliverability (SPF/DKIM/DMARC), production tile-provider terms and attribution text, hosted Neon parity (rerun S4 and pgTAP against a Neon branch, ticket 88), Vercel CDN/ISR invalidation timing, real dataset quality, legal reviews, Lighthouse numbers on production infra |

## 5. Commands

`pnpm test` (Vitest unit) · `pnpm test:integration` (S1–S6, S8–S11 against the local stack) · `pnpm test:e2e` (S7) · `pnpm check` (format, lint, typecheck, `node docs/brand/tools/contrast.mjs`, unit tests) · `pnpm db:start`, `pnpm db:migrate`, `pnpm db:seed:demo`.
Implemented (2026-10-31; README "Local development" has the full list): `pnpm test` (unit) · `pnpm test:integration` (S4, the S6 Proxy cases and S8 `content:sync`) · `pnpm test:db` (S4 grants and RLS, pgTAP) · `pnpm test:e2e` (S6 over HTTP, S7) · `pnpm check` · `pnpm bootstrap` (start, migrate, seed) · `pnpm db:migrate` · `pnpm db:reset`. `pnpm db:seed:demo` arrives with ticket 06. Results: `docs/STATUS.md`.
