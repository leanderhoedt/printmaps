# Implementation Path — proposed vertical slices

**Date:** 2026-10-29 · **Status:** Proposal to feed `/to-tickets`. **Not a task tracker.** Tickets live only in `.scratch/` once `/to-tickets` runs.
Every slice is UI → service → DB → tests, demoable on its own, and traced to FR IDs (FR-051–054 are the proposed additions in `SPEC-AUDIT.md` §4).

## 1. Slice graph

```mermaid
graph TD
  S0[S0 Walking skeleton] --> S1[S1 Discovery list SSR]
  S1 --> S2[S2 Map enhancement]
  S0 --> S4[S4 Auth & roles]
  GA{{Gate A brand approval}} --> S3[S3 Brand foundation]
  S0 --> S3
  S4 --> S5[S5 Nominations & corrections + moderation]
  S5 --> S6[S6 Claims & owner dashboard]
  S5 --> S7[S7 Publishing lifecycle & visibility]
  S6 --> S8[S8 Media & rights]
  S3 --> S9[S9 OG & social exports]
  S7 --> S9
  S8 --> S9
  S1 --> S10[S10 Places & capability pages + SEO]
  S3 --> S10
  S7 --> S10
  S3 --> S11[S11 Transparency pages + PREPTA panel]
  S6 --> S11
  S5 --> S12[S12 CSV import]
  S7 --> S12
  S12 --> S13[S13 Admin reporting, stale queue, retention]
  S6 --> S13
  S2 & S9 & S10 & S11 & S13 --> S14[S14 Hardening & release readiness]
```

| Slice | Demonstrable behaviour | FRs | Seams | Blocked by |
|---|---|---|---|---|
| **S0 Walking skeleton** | `pnpm dev` from clean checkout. Migrations + `db:seed:demo`. `/shops/demo-print-house-01` renders SSR with capability rows, provision and evidence labels, and "Not provided". `pnpm check` green. Demo-mode guard fails a production build. | 014 (part), 015, 037, 049 (part), 050, FR-054 (gazetteer table) | S4 (part), S6 (part), S8 | — |
| **S1 Discovery list** | `/explore` SSR list with a native GET filter form (works with JS off): parser chips, AND/OR facets, in-house, ranking, URL round-trip, zero-result state with reset + nominate CTA, capped `/api/shops` | 006–008, 010, 011, 045, 046 | S1, S7 J4 | S0 |
| **S2 Map enhancement** | MapLibre lazy-loaded. List ↔ map sync. Server aggregates when > 500. Mobile list/map toggle + sheet. Opt-in geolocation (rounded). Tiles-down banner, list unaffected. | 005, 009, 012, 047 | S1, S7 J2/J3/J8 | S1 |
| **S3 Brand foundation** | Approved tokens/fonts (self-hosted), components with all states, header/nav/footer, maker credit, home hero with honest counts, applied to S0–S2 screens | 001–004, 030 | S7 J5/J6/J9, contrast script | S0, **Gate A** |
| **S4 Auth & roles** | Magic link via local mail catcher, server-verified sessions, role grant CLI, protected routes, RLS policies + public projection views, no account enumeration | 024, 049, FR-053 (part) | S3 (part), S4, S11 | S0 |
| **S5 Nominations & corrections** | `/add-shop`, `/report/[id]` (correction / problem / privacy-removal types), dedupe candidates, rate limits, editor queue, decisions with notes, revisions, audit | 013 (write), 020–023, 034 (part), 035 (part), FR-052 | S2, S9 (part) | S4 |
| **S6 Claims & owner dashboard** | Claim with evidence (private storage), competing-claim handling, editor decision, `/dashboard` proposals, truthful label downgrade, unclaim/delete request | 025–029 | S3, S4 | S5 |
| **S7 Publishing lifecycle** | Publish/suppress/restore/merge. 308/410/404 matrix. Slug history. Cache-tag invalidation. Sitemap and robots. Suppressed listing gone everywhere. | 019, 035, 042 (part), 048, 049 | S6 | S5 |
| **S8 Media & rights** | Upload → magic-byte/size/dimension checks → EXIF strip → rights fields + allowed uses → moderation → public bucket only after approval → branded placeholder otherwise | 016, 034 (media) | S5 (part) | S6 |
| **S9 OG & social exports** | `/api/og/*` for home/city/capability/shop. Owner/editor export of 1080×1350, 1080×1920, 1200×630 PNG/JPEG. Public text-only share card. Copy link / Web Share. | 017, 018, 027, 040, 041 | S5 | S3, S7, S8 |
| **S10 Places & capabilities** | `/places/be/[city]` and `/capabilities/[slug]` with query-backed lists, approved intros from `content/`, thresholds, JSON-LD, sitemap entries, alias redirects | 039, 042 | S6 | S1, S3, S7 |
| **S11 Transparency & PREPTA** | `/about`, `/methodology` (ranking formula + label meanings), `/press` kit, `/privacy` + `/terms` stubs marked "pending legal review", `/contact`, owner-only PREPTA panel behind config + approved content | 030–033, 043, 044 | S8, S9 | S3, S6 |
| **S12 CSV import** | Upload → mapping → dry-run preview → per-row errors and dedupe → approve with source/licence → rollback by batch | 036 | S10 | S5, S7 |
| **S13 Ops reporting & retention** | Admin reporting (totals, unclaimed, latency, provenance coverage), stale queue, privacy-request SLA view, retention purge job | 034 (stale), 038, FR-051, FR-052 (SLA) | S2, S9 | S6, S12 |
| **S14 Hardening** | Full axe + keyboard + VoiceOver notes, perf budgets measured on fixtures, security tests (XSS/SSRF/open redirect/role escalation), runbook, `.env.example`, deployment checklist, CI workflow file | 004, 045–050 | all | S2, S9, S10, S11, S13 |

Coverage: every FR-001–050 appears in at least one slice. Scenario mapping is in `SPEC-AUDIT.md` §7.

## 2. Suggested first demo (S0 + S1, brand-independent)

> With **JavaScript disabled**, open `http://localhost:3000/explore?q=Ghent&process=offset_sheetfed&inHouse=1`.
> - You see exactly **Demo Print House 01**, marked *In-house · Editor checked · 03 Sep 2026*.
> - Remove `inHouse=1` and Demo Offset Works 03 appears marked *Outsourced · Imported*.
> - The suppressed fixture D15 never appears.
> - Open the profile. Missing fields say "Not provided".
> - `pnpm test:integration` (S1) passes. Its exit code is recorded in `docs/STATUS.md`.

This proves the hardest invariants first: query semantics, neutrality, provenance labels, visibility and SSR. It needs no brand approval and no vendor keys.

## 3. Provider and human blockers

| Blocker | Blocks (production only) | Local substitute that keeps work moving |
|---|---|---|
| Hosted Supabase project + keys | Staging/prod DB, Auth, Storage | Supabase local stack (Docker 29.7.2 present; CLI via `pnpm dlx supabase`) |
| Map tile provider + terms | Production map | Minimal local style; tiles-down path tested |
| SMTP provider + DNS (SPF/DKIM) | Real magic-link and notification delivery | Local mail catcher; `FakeTransport` failure modes |
| Domain + name clearance (D-001) | `siteUrl`, OG absolute URLs, launch | `NEXT_PUBLIC_SITE_URL=http://localhost:3000` |
| PREPTA URL/assets (D-008) | Maker link, PREPTA panel | Text-only credit; panel hidden; test-only `https://prepta.example` |
| Licensed dataset (D-009) | Any public data | Labelled demo fixtures; importer tested on fixture CSVs |
| Controller/legal/contact (D-010) | Privacy/terms, `/contact`, Art. 14 approach | Stubs marked "pending legal review"; production build guard |
| Git remote (GitHub or other) | CI runs, PRs | `pnpm check` locally; CI workflow file committed but not running |
| Vercel project | Hosting, ISR/CDN behaviour | `next build && next start` locally |

## 4. Working method under ADR-0002 (GitButler lanes, no worktrees)

- One ticket = one **new** lane: `but commit -b <ticket-slug> …`. Follow-up commits for that ticket stay on its lane.
- Run `/implement <ticket>` per ticket (not `/implement-spec`). TDD at the seams above, then `/code-review`.
- **Dependent tickets need their parent landed.** A child ticket that touches the parent's files would otherwise be forced to stack onto the parent's lane. So the rhythm is: finish ticket → review → `but land <lane>` (**your approval**) → next ticket on a fresh lane.
- Independent tickets on the frontier (for example S2 and S4 once S1 and S0 are landed) can run as parallel lanes in the same workspace.
