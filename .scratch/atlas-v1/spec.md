# Print Shop Atlas v1: ticket backlog

**Status:** published 2026-10-30. The owner approved the breakdown with revisions (D-033): every MUST requirement in P0, the marketing essentials in P0, fewer blocking edges, milestones A–E.
**Baseline:** local main `0d89a35`. Nothing is deployed.
**Tracker:** this folder (`docs/agents/issue-tracker.md`). One file per ticket in `issues/`, numbered in dependency order (blockers first) for 01–78; tickets added later (the Neon migration, 79–89, D-044) may block earlier ones. **The ticket files are the only source:** the tables and the graph below are generated from them.
**Requirements live in the canonical documents, not here:** `docs/01-PRODUCT-SPEC.md` v1.3, `docs/review/IMPLEMENTATION-PATH.md`, `docs/review/CONSISTENCY-AUDIT.md` §4, `docs/brand/VISUAL-REVIEW.md` round 2, `docs/brand/BRAND-VALIDATION.md` §9, `docs/adr/0006-frontend-stack-nextjs-shadcn-tailwind.md`, plus COPY, COMPONENT-STATES, DESIGN-TOKENS, TEST-SEAMS and docs/02–06.
**Consistency check:** `python3 docs/review/tools/check-tickets.py` (numbering, no dependency cycle, P0 depends only on P0, required sections, MUST coverage, the launch gate (68) depends on every P0 ticket, generated sections current). After editing a ticket, run it with `--write` to refresh the generated sections.

## 1. Already done (not ticketed)
- The approved brand system: tokens, typography, COPY, COMPONENT-STATES, logo and favicon set (`public/brand`).
- The approved validation designs: the D-025 prototypes and the D-031 landscape validation (standalone HTML references in `docs/brand/`).
- The Next.js 16 + shadcn/ui baseline (D-032): 13 restyled components, the segmented control, the toast API, token tests and the `/design-system` stack check.

D-025 and D-031 are complete **as approved designs**. The app has no database, search or map yet, so the B-milestone tickets implement them, using the prototypes as the reference and without redesign.

## 2. Priorities
<!-- generated: counts -->
| Priority | Meaning | Tickets | Sizes |
|---|---|---|---|
| **P0** | Every MUST requirement of spec v1.3, plus the owner's marketing essentials (D-033). Required for launch. | 90 | 22 S · 50 M · 18 L |
| **P1** | Optional enhancements, each with a documented reason (§5) | 8 | 5 S · 3 M · 0 L |
| **P2** | Post-launch, status `needs-triage`, each with a documented reason (§5) | 8 | 2 S · 4 M · 2 L |
<!-- /generated -->

No MUST requirement is deferred: every FR-001–054 appears in at least one P0 ticket (§7), and the launch gate (68) depends on every P0 ticket. Sizes: **S** = a few files at one seam; **M** = several files or seams, fits one context window comfortably; **L** = fills one context window (split it before starting if it would not fit).

## 3. Milestones
Checkpoints, not permission to omit requirements. A milestone is reached when all its P0 tickets have landed. Independent tickets run as parallel GitButler lanes, so B, C and D overlap.

<!-- generated: milestones -->
| Milestone | P0 tickets | P1 / P2 |
|---|---|---|
| A · Technical foundation | 01, 02, 03, 04, 05, 06, 07, 10, 16, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88 | — |
| B · Discoverable atlas | 08, 09, 11, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 23, 25, 27, 28, 34, 35, 62, 89, 90, 91 | 69, 71, 72, 96, 97 |
| C · Organic distribution | 24, 29, 30, 40, 41, 42, 43, 44, 45, 46, 63, 99 | 70, 73 |
| D · Shop participation | 26, 31, 32, 33, 36, 37, 38, 39, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 93, 94, 95, 98 | 75, 76, 78, 100, 106 |
| E · Launch readiness | 47, 59, 60, 61, 64, 65, 66, 67, 68, 92, 102, 103, 104 | 74, 77, 101, 105 |
<!-- /generated -->

- **A · Technical foundation:** database, taxonomy, gazetteer, fixtures, CI and quality gates, site chrome and message catalogue, sign-in, roles, MFA.
- **B · Discoverable atlas:** search, filters (including the trade filter), ranking, map with the early map-to-profile slice, phone and landscape layouts, landing, profiles, publishing core.
- **C · Organic distribution:** sharing, link previews, share assets, city and capability pages, Instagram templates, licensed media in share outputs, press kit, aggregate analytics.
- **D · Shop participation:** nominations and their entry points, moderation, corrections, claims, owner dashboard and edits, media, owner share kit, PREPTA owner panel, CSV import, reporting.
- **E · Launch readiness:** privacy requests, data export, retention, legal pages, security verification, accessibility and performance audit, production readiness, real devices, Gate C.

## 4. Dependency graph (P0)
<!-- generated: graph -->
```mermaid
flowchart TD
  subgraph MA["A · Technical foundation"]
    T01["01 Walking skeleton"]
    T02["02 Reproducible offline setup, CI…"]
    T03["03 Taxonomy from `content/` with an…"]
    T04["04 Site header, footer, maker…"]
    T05["05 Place gazetteer, place parsing…"]
    T06["06 Labelled demo fixtures, public…"]
    T07["07 Passwordless sign-in with a mail…"]
    T10["10 Roles, row-level security and…"]
    T16["16 Editor and admin MFA with the…"]
    T79["79 Neon migration plan, dependency…"]
    T80["80 Local Postgres + PostGIS stack,…"]
    T81["81 Baseline schema and security…"]
    T82["82 Server data access on pg"]
    T83["83 Better Auth"]
    T84["84 Staff MFA, set-up codes and…"]
    T85["85 Identity and data migration from…"]
    T86["86 Tests, CI and tooling on the new…"]
    T87["87 Remove Supabase from the codebase"]
    T88["88 Neon development project,…"]
  end
  subgraph MB["B · Discoverable atlas"]
    T08["08 Explore list"]
    T09["09 Shop profile"]
    T11["11 Map-to-profile tracer"]
    T12["12 Text search"]
    T13["13 Capability filters with in-house…"]
    T14["14 Precision-aware distance for…"]
    T15["15 Pagination, sort and API limits"]
    T17["17 About and methodology pages"]
    T18["18 Map completeness and accessible…"]
    T19["19 Unified specialty search"]
    T20["20 Results follow the map, camera…"]
    T21["21 Profile mini-map that respects…"]
    T22["22 Production basemap and the…"]
    T23["23 Landing page"]
    T25["25 Publish, suppress and restore"]
    T27["27 "Use my location""]
    T28["28 Phone map-first layout with the…"]
    T34["34 Landscape side panel"]
    T35["35 Landing opens map-first on phones"]
    T62["62 "Serves the trade" filter"]
    T89["89 Place search with a city/nearby…"]
    T90["90 Results first on Explore after a…"]
    T91["91 "Show more" pagination on Explore"]
  end
  subgraph MC["C · Organic distribution"]
    T24["24 Share a profile"]
    T29["29 Link-preview images for home and…"]
    T30["30 Sitemap, robots and index…"]
    T40["40 City pages"]
    T41["41 Capability pages"]
    T42["42 Link-preview images for city and…"]
    T43["43 Editor social asset generator"]
    T44["44 Privacy-safe aggregate analytics"]
    T45["45 Shop share assets from public data"]
    T46["46 Press kit page"]
    T63["63 Licensed logos and photos in…"]
    T99["99 The R2 storage adapter, verified…"]
  end
  subgraph MD["D · Shop participation"]
    T26["26 Nominate a shop"]
    T31["31 Renames, merges and archived…"]
    T32["32 Editor review of nominations"]
    T33["33 Request a claim"]
    T36["36 Add a shop"]
    T37["37 Duplicate detection"]
    T38["38 Suggest a correction and report…"]
    T39["39 Editor claim decisions"]
    T48["48 Owner dashboard and reviewed…"]
    T49["49 Unclaim, delete requests and…"]
    T50["50 Shop media uploads with rights…"]
    T51["51 Owner capability edits with…"]
    T52["52 CSV import"]
    T53["53 Private claim evidence documents"]
    T54["54 Approved media on profiles with…"]
    T55["55 Owner share kit in the dashboard"]
    T56["56 PREPTA resource panel for shop…"]
    T57["57 CSV import"]
    T58["58 Admin reporting and the…"]
    T93["93 An approved owner edit dates the…"]
    T94["94 "Confirm details are current"…"]
    T95["95 CSV import"]
    T98["98 Claim evidence"]
  end
  subgraph ME["E · Launch readiness"]
    T47["47 Removal and privacy requests"]
    T59["59 Personal-data access export"]
    T60["60 Contact, privacy and terms pages"]
    T61["61 Retention schedule and purge job"]
    T64["64 Security verification against…"]
    T65["65 Accessibility, privacy and…"]
    T66["66 Production readiness without…"]
    T67["67 Real-device validation on iOS…"]
    T68["68 Launch readiness"]
    T92["92 Remove or redact one personal…"]
    T102["102 A profile can keep showing the…"]
    T103["103 The landscape side panel moves…"]
    T104["104 Count the browser's street-tile…"]
  end
  T01 --> T02
  T01 --> T03
  T01 --> T04
  T03 --> T05
  T05 --> T06
  T04 --> T07
  T06 --> T08
  T06 --> T09
  T07 --> T10
  T08 --> T11
  T08 --> T12
  T08 --> T13
  T08 --> T14
  T82 --> T14
  T08 --> T15
  T10 --> T16
  T04 --> T17
  T11 --> T18
  T12 --> T19
  T13 --> T19
  T11 --> T20
  T14 --> T20
  T09 --> T21
  T11 --> T21
  T11 --> T22
  T04 --> T23
  T08 --> T23
  T11 --> T23
  T13 --> T23
  T09 --> T24
  T08 --> T25
  T09 --> T25
  T16 --> T25
  T82 --> T25
  T84 --> T25
  T04 --> T26
  T05 --> T26
  T20 --> T27
  T20 --> T28
  T09 --> T29
  T25 --> T29
  T25 --> T30
  T25 --> T31
  T16 --> T32
  T25 --> T32
  T26 --> T32
  T09 --> T33
  T10 --> T33
  T28 --> T34
  T23 --> T35
  T28 --> T35
  T08 --> T36
  T23 --> T36
  T26 --> T36
  T32 --> T37
  T25 --> T38
  T32 --> T38
  T16 --> T39
  T33 --> T39
  T08 --> T40
  T30 --> T40
  T40 --> T41
  T29 --> T42
  T41 --> T42
  T13 --> T43
  T16 --> T43
  T29 --> T43
  T09 --> T44
  T13 --> T44
  T16 --> T44
  T26 --> T44
  T24 --> T45
  T29 --> T45
  T44 --> T45
  T17 --> T46
  T38 --> T47
  T38 --> T48
  T39 --> T48
  T44 --> T48
  T39 --> T49
  T25 --> T50
  T48 --> T50
  T48 --> T51
  T16 --> T52
  T37 --> T52
  T33 --> T53
  T09 --> T54
  T50 --> T54
  T45 --> T55
  T48 --> T55
  T44 --> T56
  T48 --> T56
  T25 --> T57
  T52 --> T57
  T32 --> T58
  T47 --> T58
  T57 --> T58
  T39 --> T59
  T47 --> T59
  T04 --> T60
  T47 --> T60
  T39 --> T61
  T47 --> T61
  T50 --> T61
  T53 --> T61
  T13 --> T62
  T43 --> T63
  T54 --> T63
  T55 --> T63
  T02 --> T64
  T15 --> T64
  T18 --> T64
  T19 --> T64
  T21 --> T64
  T22 --> T64
  T27 --> T64
  T31 --> T64
  T34 --> T64
  T35 --> T64
  T36 --> T64
  T42 --> T64
  T46 --> T64
  T49 --> T64
  T51 --> T64
  T56 --> T64
  T58 --> T64
  T59 --> T64
  T60 --> T64
  T61 --> T64
  T62 --> T64
  T63 --> T64
  T15 --> T65
  T18 --> T65
  T19 --> T65
  T21 --> T65
  T22 --> T65
  T27 --> T65
  T31 --> T65
  T34 --> T65
  T35 --> T65
  T36 --> T65
  T42 --> T65
  T46 --> T65
  T49 --> T65
  T51 --> T65
  T53 --> T65
  T56 --> T65
  T58 --> T65
  T60 --> T65
  T62 --> T65
  T63 --> T65
  T02 --> T66
  T64 --> T66
  T18 --> T67
  T19 --> T67
  T34 --> T67
  T35 --> T67
  T36 --> T67
  T65 --> T68
  T66 --> T68
  T67 --> T68
  T87 --> T68
  T88 --> T68
  T89 --> T68
  T90 --> T68
  T91 --> T68
  T92 --> T68
  T93 --> T68
  T94 --> T68
  T95 --> T68
  T98 --> T68
  T99 --> T68
  T102 --> T68
  T103 --> T68
  T104 --> T68
  T79 --> T80
  T80 --> T81
  T81 --> T82
  T82 --> T83
  T83 --> T84
  T84 --> T85
  T84 --> T86
  T10 --> T87
  T31 --> T87
  T85 --> T87
  T86 --> T87
  T87 --> T88
  T82 --> T89
  T11 --> T90
  T15 --> T90
  T89 --> T90
  T12 --> T91
  T15 --> T91
  T38 --> T92
  T47 --> T92
  T48 --> T93
  T93 --> T94
  T57 --> T95
  T53 --> T98
  T54 --> T99
```
<!-- /generated -->

### Earliest start (waves)
A ticket can start once every ticket it is blocked by has landed. Tickets in one wave can run in parallel lanes.

<!-- generated: waves -->
| Wave | Tickets |
|---|---|
| 1 | 01, 79, 102, 103, 104 |
| 2 | 02, 03, 04, 80 |
| 3 | 05, 07, 17, 81 |
| 4 | 06, 10, 26, 46, 82 |
| 5 | 08, 09, 16, 83, 89 |
| 6 | 11, 12, 13, 14, 15, 24, 25, 33, 84 |
| 7 | 18, 19, 20, 21, 22, 23, 29, 30, 31, 32, 39, 44, 53, 62, 85, 86, 90, 91 |
| 8 | 27, 28, 36, 37, 38, 40, 43, 45, 49, 87, 98 |
| 9 | 34, 35, 41, 47, 48, 52, 88 |
| 10 | 42, 50, 51, 55, 56, 57, 59, 60, 67, 92, 93 |
| 11 | 54, 58, 61, 94, 95 |
| 12 | 63, 99 |
| 13 | 64, 65 |
| 14 | 66 |
| 15 | 68 |

- **Critical path (15 tickets):** 01 → 03 → 05 → 06 → 08 → 25 → 32 → 38 → 48 → 50 → 54 → 63 → 64 → 66 → 68.
<!-- /generated -->

- **Early integrated slice:** the map-to-profile tracer (11) starts as soon as the explore list (08) lands.
- **Changed after the owner's review:** the landing no longer waits for the phone sheet (its phone map-first part is a separate ticket); share assets and the editor generator no longer wait for the media pipeline (licensed media follows in its own P0 ticket); the map-to-profile journey moved right after the explore list; security, accessibility, performance and cross-browser gates start in 02 and run in every ticket, with the final audits at the end.
- **Changed after the two-axis review:** the "Serves the trade" filter and licensed media in share outputs are P0; Add-a-shop entry points have their own ticket; analytics is wired before the claim, share and PREPTA tickets that emit events; the final security audit, the accessibility audit and the launch gate depend on every ticket they verify.

## 5. Inventory

### P0
<!-- generated: inventory-P0 -->
| # | Ticket | Milestone | Size | Status | Blocked by |
|---|---|---|---|---|---|
| 01 | Walking skeleton: a demo shop profile served from the database | A | L | done | — |
| 02 | Reproducible offline setup, CI workflow and early quality gates | A | M | done | 01 |
| 03 | Taxonomy from `content/` with an idempotent sync | A | M | blocked | 01 |
| 04 | Site header, footer, maker credit and message catalogue | A | M | done | 01 |
| 05 | Place gazetteer, place parsing and shop place validation | A | L | done | 03 |
| 06 | Labelled demo fixtures, public visibility guard and demo-mode build guard | A | L | done | 05 |
| 07 | Passwordless sign-in with a mail adapter | A | M | done | 04 |
| 08 | Explore list: place search with neutral, deterministic ranking (works without JavaScript) | B | L | done | 06 |
| 09 | Shop profile: the complete public profile | B | M | done | 06 |
| 10 | Roles, row-level security and the authorization boundary | A | L | done | 07 |
| 11 | Map-to-profile tracer: live map, marker, card, profile (early integrated slice) | B | M | done | 08 |
| 12 | Text search: name and alias ranking with accent folding | B | M | done | 08 |
| 13 | Capability filters with in-house semantics and accurate counts | B | L | done | 08 |
| 14 | Precision-aware distance for city-level listings (D-028) | B | M | done | 08, 82 |
| 15 | Pagination, sort and API limits | B | M | done | 08 |
| 16 | Editor and admin MFA with the admin shell | A | L | done | 10 |
| 17 | About and methodology pages | B | S | done | 04 |
| 18 | Map completeness and accessible selection | B | L | done | 11 |
| 19 | Unified specialty search (AM-16) | B | L | done | 12, 13 |
| 20 | Results follow the map, camera in the URL, back and forward | B | L | done | 11, 14 |
| 21 | Profile mini-map that respects location precision | B | S | done | 09, 11 |
| 22 | Production basemap and the Printed Atlas map style | B | M | done | 11 |
| 23 | Landing page | B | M | done | 04, 08, 11, 13 |
| 24 | Share a profile: copy link and native share | C | S | done | 09 |
| 25 | Publish, suppress and restore: one source of public truth | B | M | done | 08, 09, 16, 82, 84 |
| 26 | Nominate a shop | D | M | done | 04, 05 |
| 27 | "Use my location" | B | S | done | 20 |
| 28 | Phone map-first layout with the results sheet (D-026) | B | L | done | 20 |
| 29 | Link-preview images for home and shop profiles | C | M | done | 09, 25 |
| 30 | Sitemap, robots and index eligibility | C | S | done | 25 |
| 31 | Renames, merges and archived listings (308/410) | D | M | done | 25 |
| 32 | Editor review of nominations | D | M | done | 16, 25, 26 |
| 33 | Request a claim | D | M | done | 09, 10 |
| 34 | Landscape side panel (D-031) in the app | B | M | done | 28 |
| 35 | Landing opens map-first on phones | B | S | done | 23, 28 |
| 36 | Add a shop: entry points on explore and the landing page | D | S | done | 08, 23, 26 |
| 37 | Duplicate detection | D | M | done | 32 |
| 38 | Suggest a correction and report a problem | D | M | done | 25, 32 |
| 39 | Editor claim decisions | D | M | done | 16, 33 |
| 40 | City pages | C | M | ready-for-human | 08, 30 |
| 41 | Capability pages | C | S | ready-for-human | 40 |
| 42 | Link-preview images for city and capability pages | C | S | done | 29, 41 |
| 43 | Editor social asset generator (Instagram templates) | C | L | done | 13, 16, 29 |
| 44 | Privacy-safe aggregate analytics | C | M | done | 09, 13, 16, 26 |
| 45 | Shop share assets from public data (4:5, 9:16, 1200×630) | C | M | done | 24, 29, 44 |
| 46 | Press kit page | C | S | done | 17 |
| 47 | Removal and privacy requests | E | M | done | 38 |
| 48 | Owner dashboard and reviewed profile edits | D | M | done | 38, 39, 44 |
| 49 | Unclaim, delete requests and ownership disputes | D | S | done | 39 |
| 50 | Shop media uploads with rights checks and moderation | D | L | done | 25, 48 |
| 51 | Owner capability edits with truthful evidence labels | D | M | done | 48 |
| 52 | CSV import: preview and validation (dry run) | D | M | done | 16, 37 |
| 53 | Private claim evidence documents | D | M | done | 33 |
| 54 | Approved media on profiles with credit and allowed-use checks | D | M | done | 09, 50 |
| 55 | Owner share kit in the dashboard | D | S | done | 45, 48 |
| 56 | PREPTA resource panel for shop owners | D | S | done | 44, 48 |
| 57 | CSV import: approve with provenance and roll back by batch | D | M | done | 25, 52 |
| 58 | Admin reporting and the stale-records queue | D | M | done | 32, 47, 57 |
| 59 | Personal-data access export | E | S | done | 39, 47 |
| 60 | Contact, privacy and terms pages | E | S | done | 04, 47 |
| 61 | Retention schedule and purge job | E | M | done | 39, 47, 50, 53 |
| 62 | "Serves the trade" filter | B | S | in-progress | 13 |
| 63 | Licensed logos and photos in share assets and social templates | C | M | done | 43, 54, 55 |
| 64 | Security verification against the threat model | E | M | ready-for-human | 02, 15, 18, 19, 21, 22, 27, 31, 34, 35, 36, 42, 46, 49, 51, 56, 58, 59, 60, 61, 62, 63 |
| 65 | Accessibility, privacy and performance audit | E | M | blocked | 15, 18, 19, 21, 22, 27, 31, 34, 35, 36, 42, 46, 49, 51, 53, 56, 58, 60, 62, 63 |
| 66 | Production readiness without deploying | E | M | ready-for-human | 02, 64 |
| 67 | Real-device validation on iOS and Android browsers (human) | E | M | ready-for-human | 18, 19, 34, 35, 36 |
| 68 | Launch readiness: licensed data and Gate C sign-offs (human) | E | L | ready-for-human | 65, 66, 67, 87, 88, 89, 90, 91, 92, 93, 94, 95, 98, 99, 102, 103, 104 |
| 79 | Neon migration plan, dependency inventory and ADR-0008 | A | M | done | — |
| 80 | Local Postgres + PostGIS stack, migration runner and scripts | A | M | done | 79 |
| 81 | Baseline schema and security model on plain Postgres | A | L | done | 80 |
| 82 | Server data access on pg: public reads, nominations and caching | A | L | done | 81 |
| 83 | Better Auth: magic-link sign-in, registration and sessions | A | L | done | 82 |
| 84 | Staff MFA, set-up codes and admin guard on the new stack | A | L | done | 83 |
| 85 | Identity and data migration from Supabase | A | M | wontfix | 84 |
| 86 | Tests, CI and tooling on the new stack | A | M | done | 84 |
| 87 | Remove Supabase from the codebase | A | S | done | 10, 31, 85, 86 |
| 88 | Neon development project, cutover and rollback runbook | A | M | done | 87 |
| 89 | Place search with a city/nearby scope and an option to widen | B | M | done | 82 |
| 90 | Results first on Explore after a search (desktop and tablet) | B | S | done | 11, 15, 89 |
| 91 | "Show more" pagination on Explore | B | M | done | 12, 15 |
| 92 | Remove or redact one personal detail without removing the listing | E | M | done | 38, 47 |
| 93 | An approved owner edit dates the profile's "last owner update" | D | S | done | 48 |
| 94 | "Confirm details are current" records an owner-confirmed date | D | S | done | 93 |
| 95 | CSV import: possible duplicates within one file | D | S | done | 57 |
| 98 | Claim evidence: malware scan and safe handling of PDFs (release blocker) | D | M | done | 53 |
| 99 | The R2 storage adapter, verified locally (hosted gate apart) | C | M | ready-for-human | 54 |
| 102 | A profile can keep showing the first of two quick changes (found by the final regression) | E | M | done | — |
| 103 | The landscape side panel moves when the page starts running (CLS 0.33–0.79 on landscape phones) | E | M | done | — |
| 104 | Count the browser's street-tile failures as a daily signal | E | S | done | — |
<!-- /generated -->

### P1
<!-- generated: inventory-P1 -->
| # | Ticket | Milestone | Size | Status | Blocked by |
|---|---|---|---|---|---|
| 69 | Consistency polish from the visual review | B | S | ready-for-agent | 11, 19, 23 |
| 70 | Growth funnel report | C | M | ready-for-agent | 44, 58 |
| 96 | Landing map and "In this view" past 50 published shops | B | S | needs-triage | — |
| 97 | At 844×340 a first wheel over the side panel can scroll the page (dark theme) | B | S | ready-for-human | — |
| 100 | PDF claim evidence through a normaliser in the isolated scanner | D | M | needs-triage | 98 |
| 101 | The phone results sheet moves after load (CLS 0.735 on Explore) | E | S | done | — |
| 105 | Signed out, the claim's evidence step was an empty page without JavaScript | E | S | done | — |
| 106 | Owners and imports record a shop's client type, with its evidence | D | M | needs-triage | 62 |
<!-- /generated -->

### P2
<!-- generated: inventory-P2 -->
| # | Ticket | Milestone | Size | Status | Blocked by |
|---|---|---|---|---|---|
| 71 | Radius and language facets in the filter UI | B | M | needs-triage | 14, 20 |
| 72 | Server-side clustering above 500 points | B | M | needs-triage | 18 |
| 73 | Stories section | C | M | needs-triage | 17 |
| 74 | Dutch and French interface | E | L | needs-triage | 65 |
| 75 | Multiple branch locations per shop | D | L | needs-triage | 31 |
| 76 | Owner auto-publish allowlist | D | S | needs-triage | 51 |
| 77 | Netherlands and Luxembourg coverage | E | M | wontfix | 68 |
| 78 | Owner reconfirmation reminder emails | D | S | needs-triage | 58 |
<!-- /generated -->

### Why these are not P0
<!-- generated: why -->
| # | Ticket | Documented reason |
|---|---|---|
| 69 | Consistency polish from the visual review | The IMPLEMENTATION-PATH release classification lists the VISUAL-REVIEW P3 polish as not release-blocking. |
| 70 | Growth funnel report | Baseline measurement is P0 (44); stage-by-stage reporting refines it once traffic exists. |
| 71 | Radius and language facets in the filter UI | The approved filter design (COPY §5, COMPONENT-STATES §2) has no radius or language control, and the API already supports radius (15). |
| 72 | Server-side clustering above 500 points | The pilot scale (100–200 shops) with bbox-capped queries (15, 20) already meets FR-046. |
| 73 | Stories section | The spec marks Stories as LATER. |
| 74 | Dutch and French interface | English at launch; the message catalogue (04) keeps the interface ready. |
| 75 | Multiple branch locations per shop | Docs/03 lets the MVP start with one location as long as the schema allows more later (01). |
| 76 | Owner auto-publish allowlist | It needs an owner-approved ADR first. |
| 77 | Netherlands and Luxembourg coverage | Expansion follows the Belgian pilot by spec. |
| 78 | Owner reconfirmation reminder emails | Reconfirmation itself is P0 (48); reminder emails wait for real staleness data. |
| 96 | Landing map and "In this view" past 50 published shops | nothing is wrong at pilot scale (under 50 published shops); it matters once the atlas grows, before launch at the latest. |
| 97 | At 844×340 a first wheel over the side panel can scroll the page (dark theme) | intermittent, on landscape phones only, and the page stays usable (the panel scrolls on the next wheel); it keeps the full E2E run from being clean. |
| 100 | PDF claim evidence through a normaliser in the isolated scanner | PDFs are off by default; claimants send photos or scans (JPEG, PNG), so launch does not wait for this. It gives claimants PDFs back safely. |
| 101 | The phone results sheet moves after load (CLS 0.735 on Explore) | a measured miss of ticket 65's targets on phones (CLS ≤ 0.1, LCP ≤ 2.5 s); the page works, but its content jumps once after load. Treated as launch-blocking by the owner (2026-11-19); fixed on main `c192e4d7` (the owner reviews D-079, O-3). |
| 105 | Signed out, the claim's evidence step was an empty page without JavaScript | a defect found by the audit and fixed at once; P1 because the claim works with JavaScript and the sign-in step is linked from the claim page. |
| 106 | Owners and imports record a shop's client type, with its evidence | ticket 62's "Serves the trade (as reported)" filter shows only while a published listing reports the client type `trade`, and nothing in the app can record one yet, so production never offers it. FR-007 makes the trade filter optional ("optionally"), so this is not a launch MUST. |
<!-- /generated -->

## 6. Rules every ticket follows

### Stack rules for UI tickets (ADR-0006 "Ticket requirements", D-032)
- Next.js App Router, React and strict TypeScript (`.ts`/`.tsx` only), Tailwind CSS v4, pnpm with exact versions.
- Real shadcn/ui components added with the pinned CLI (`pnpm exec shadcn add <name>`) and restyled in place, or custom domain components (map, markers, clusters, shop cards, editorial layouts, social renderers) that compose them. No hand-written look-alikes, no second UI library without an ADR.
- Brand tokens only: no raw hex, arbitrary colour or shadow, default Tailwind palette or default shadcn look. A shared branded variant when a pattern appears on two screens. Lucide for generic glyphs.
- Server Components by default; `"use client"` only at interactive leaves. MapLibre GL JS loaded with `next/dynamic`, always with the list-only fallback.
- Search, ranking and authorisation on the server (Route Handlers or Server Actions); Supabase PostgreSQL/PostGIS, Auth and Storage with RLS.
- COMPONENT-STATES states at 360, 390, 768, 1280 and 1440 wide in light and dark; axe clean; keyboard and focus-visible checked; touch targets ≥ 44px on phones; toasts only through `lib/toast`; a new shadcn component also appears on `/design-system` until the accessibility audit retires it.
- PREPTA appears only where COPY §9 places it: the maker credit (GLOSSARY: maker disclosure) in the footer, the landing attribution line, About, methodology, the privacy policy, press, link previews and share assets; the transactional email footer; the claim entry's neutrality line ("You never need PREPTA to claim, edit or be listed."); and the owner-only panel. Never in search, map, cards, profile content or ranking (FR-032).

### Verification for every ticket (incremental gates)
- `pnpm check` (format, typecheck, lint, unit, contrast).
- Database changes: `pnpm test:integration` against a disposable local database, at the TEST-SEAMS seam the ticket names.
- UI changes: `pnpm test:e2e` with axe at the five widths in light and dark and the keyboard path for new interaction. **Once 02 has landed**, journey specs also run on WebKit (mobile) and Firefox, and the first-load JS budget applies.
- New input, write or auth paths: security tests for validation, authorisation (S4), rate limits and output escaping; once 02 has landed, also the dependency audit and secret scan.
- Two-axis `/code-review` (Standards and Spec) with no unresolved critical or high finding.
- Real results only: commands and exit codes are recorded; nothing is reported as passed unless it ran; untested cases are listed as untested.

### Status lifecycle
- Triage roles from `docs/agents/triage-labels.md`: `needs-triage` (all P2), `needs-info` (waiting for an owner input), `ready-for-agent`, `ready-for-human`, `wontfix`.
- Delivery: `in-progress` while the ticket's lane is open, `done` when the lane has landed, `blocked` with a written reason when a requirement cannot be completed (spec Gate B). Never `done` because a component renders (spec §12).

### Definition of done
- docs/06 per-ticket definition of done: FR IDs, blocking edges, a demo action and evidence; typed and tested; migrations with rollback notes; accessible and responsive; no private data exposure; error and empty states.
- Acceptance criteria checked, with test files or evidence linked under the ticket's `## Comments`, and `Status:` updated.
- The lane lands under D-021 (checks, `/code-review`, `but pull --check`), with a `docs/review/LANE-LOG.md` entry and `docs/STATUS.md` updated (branch, commands, exit codes, FR states, next tickets, blockers).
- Never deployed without the owner's explicit approval (CLAUDE.md, D-021).

### Workflow (D-033)
- One ticket = one **new** GitButler lane (ADR-0002); never a git worktree. Independent frontier tickets run as parallel lanes; a dependent ticket starts after its blockers land.
- `/implement` and `/implement-spec` can only be started by the owner (both are owner-invoked skills); `/implement-spec` also uses worktrees, which ADR-0002 forbids. The owner asked for autonomous implementation (D-033), so Claude implements each ticket with the model-invoked `tdd` skill and the two-axis `/code-review`. The owner can start `/implement` for any ticket at any time.
- Owner-dependent inputs (§8) block production verification only; local adapters, fixtures and tests proceed.

## 7. FR → ticket matrix (P0)
<!-- generated: matrix -->
| FR | P0 tickets |
|---|---|
| FR-001 | 23 |
| FR-002 | 04, 60 |
| FR-003 | 23 |
| FR-004 | 02, 04, 65 |
| FR-005 | 11, 20, 28, 34, 35, 67, 90 |
| FR-006 | 08, 12, 19, 36, 82 |
| FR-007 | 13, 62 |
| FR-008 | 08, 15, 18, 20, 91 |
| FR-009 | 11, 18, 22, 67 |
| FR-010 | 08, 18, 82, 89, 91 |
| FR-011 | 08, 12, 13, 14, 15, 20, 81, 82, 89 |
| FR-012 | 27, 44 |
| FR-013 | 01, 08, 11, 26, 38, 82 |
| FR-014 | 01, 09, 11, 14, 21, 24, 33, 81 |
| FR-015 | 01, 06, 09, 51, 82 |
| FR-016 | 50, 54, 63 |
| FR-017 | 29 |
| FR-018 | 24, 45, 55, 63 |
| FR-019 | 06, 25, 30, 31, 47, 64, 81, 82, 92 |
| FR-020 | 26, 36, 37, 82 |
| FR-021 | 38 |
| FR-022 | 26, 37, 52, 95 |
| FR-023 | 26, 32 |
| FR-024 | 07, 10, 33, 39, 64, 83, 93, 94 |
| FR-025 | 33, 39, 49, 53, 98 |
| FR-026 | 10, 48, 51 |
| FR-027 | 24, 48, 55 |
| FR-028 | 49 |
| FR-029 | 09, 39, 51, 93, 94 |
| FR-030 | 04, 17, 23, 60 |
| FR-031 | 56 |
| FR-032 | 08, 17, 56 |
| FR-033 | 44, 56, 65 |
| FR-034 | 25, 32, 50, 58 |
| FR-035 | 25, 31, 32, 38 |
| FR-036 | 52, 57, 95 |
| FR-037 | 03, 05, 19, 41 |
| FR-038 | 58 |
| FR-039 | 40, 41 |
| FR-040 | 29, 42, 43, 45 |
| FR-041 | 43, 45, 63 |
| FR-042 | 09, 30, 40, 41 |
| FR-043 | 17 |
| FR-044 | 46 |
| FR-045 | 02, 08, 65 |
| FR-046 | 08, 15, 82, 89, 91 |
| FR-047 | 07, 18, 22, 66, 83 |
| FR-048 | 25, 82, 102 |
| FR-049 | 06, 10, 25, 29, 30, 37, 47, 64, 68, 81 |
| FR-050 | 02, 06, 66, 68 |
| FR-051 | 49, 53, 61, 83, 92, 98 |
| FR-052 | 47, 58, 59, 60, 92 |
| FR-053 | 10, 16, 64, 81, 84, 85 |
| FR-054 | 05, 40, 52, 81 |
<!-- /generated -->

## 8. Owner inputs and open decisions
| Input | Record | Until supplied |
|---|---|---|
| Public name, domain, trademark | D-001, Gate C | `NEXT_PUBLIC_SITE_URL` stays configurable; no launch |
| Pilot city cluster | D-004 | Fixtures only |
| Tile provider and terms | D-007, DP-16 | Development style or dev key (production basemap ticket) |
| PREPTA URL, approved product copy and assets | D-008 | Plain-text credit; owner panel hidden; About copy marked pending |
| Licensed starter dataset and gazetteer licence | D-009, DP-25 | Labelled fixtures; importer tested on fixture CSVs |
| Data controller, privacy notice, terms, Art. 14 approach, consent-banner confirmation | D-010, D-019 | Pages marked pending legal review; no launch |
| Hosting region, Supabase and Vercel projects | DP-28 | Local stack |
| SMTP provider and DNS | DP-29 | Local inbox and fake transport |
| Git remote | IMPLEMENTATION-PATH §3 | CI workflow committed, not running |
| Approved taxonomy definitions: the owner reviews the decision pack of all 34 (`docs/review/TAXONOMY-DECISION-PACK.md`) before any production sync; five concepts are approved for development and demo use only (2026-10-31) | D-035 | Draft terms live in demo mode only; the production sync fails on an active draft |
| Moderators and moderation turnaround; claim workload | D-012 | Fixture editor accounts |
| Claude's choices awaiting veto: landscape prototype choices (COMPONENT-STATES §3a), the 14 ADR-0006 choices, share assets for every listing (VISUAL-REVIEW round 2), K-01…K-04 | ADR-0006, CONSISTENCY-AUDIT | Implemented as documented |

Each affected ticket names its owner blocker in its own `## Owner blockers` section.

## 9. Specification notes found while ticketing
1. FR-012 says geolocation is "entirely optional", but the approved COPY and COMPONENT-STATES include the locate control. It is built as an opt-in P0 feature.
2. FR-007 said "optionally trade-only", while COPY §5, SPEC-AUDIT A-18 and the approved components showed "Serves the trade (as reported)". Following the approved design and the owner's "do not downgrade MUST requirements", the filter is P0. *Resolved by D-084 §13 (owner, 2026-11-29):* FR-007 now names "Serves the trade (as reported)": shops that report the client type `trade`, which does not mean trade-only.
3. FR-011 (D-028) refers to "the radius facet", but the approved filter design has no radius control. The API parameter is P0; a UI control is P2.
4. IMPLEMENTATION-PATH SL2 and TEST-SEAMS S1 mention server aggregates above 500 points. That check moves with the P2 clustering ticket: bbox-capped queries meet FR-046 at pilot scale.
5. TEST-SEAMS S6 disallows `/api` in robots.txt; link-preview images therefore use Next.js `opengraph-image` routes outside `/api`, so crawlers can fetch them.
6. The owner's D-025 instruction covers landscape on tablets as well as phones; the landscape ticket checks tablets at 768×1024 and 1024×768.
7. The spec's §10 Gate A state line still said the validation designs needed approval; it was updated in this lane after D-025.
