# Implementation Path — proposed vertical slices

**Date:** 2026-10-29 · **Status:** Proposal to feed `/to-tickets`. **Not a task tracker.** Tickets live only in `.scratch/` once `/to-tickets` runs.
**Tickets (2026-10-30):** `.scratch/atlas-v1/` (78 tickets, D-033). Its `spec.md` has the milestones, the dependency graph and the FR → ticket matrix. Where this proposal and the tickets differ in slicing or order, the tickets win. Requirements, and the owner's verbatim instructions below, still govern; a conflict there needs a recorded decision or an ADR (CLAUDE.md).
Every slice is UI → service → DB → tests, demoable on its own, and traced to FR IDs.
- Slices are **SL0–SL14**. Test seams are **S1–S11** (`TEST-SEAMS.md`); the IDs are deliberately different.
- FR-051–054 were added in spec v1.1 (owner-approved via DP-AM). The canonical FR→slice→seam→scenario matrix is `CONSISTENCY-AUDIT.md` §4.

## 1. Slice graph

```mermaid
graph TD
  SL0[SL0 Walking skeleton] --> SL1[SL1 Discovery list SSR]
  SL1 --> SL2[SL2 Map enhancement]
  SL0 --> SL4[SL4 Auth & roles]
  GA{{Gate A brand approval}} --> SL3[SL3 Brand foundation]
  SL0 --> SL3
  SL4 --> SL5[SL5 Nominations & corrections + moderation]
  SL5 --> SL6[SL6 Claims & owner dashboard]
  SL5 --> SL7[SL7 Publishing lifecycle & visibility]
  SL6 --> SL8[SL8 Media & rights]
  SL3 --> SL9[SL9 OG & social exports]
  SL7 --> SL9
  SL8 --> SL9
  SL1 --> SL10[SL10 Places & capability pages + SEO]
  SL3 --> SL10
  SL7 --> SL10
  SL3 --> SL11[SL11 Transparency pages + PREPTA panel]
  SL6 --> SL11
  SL5 --> SL12[SL12 CSV import]
  SL7 --> SL12
  SL12 --> SL13[SL13 Admin reporting, stale queue, retention]
  SL6 --> SL13
  SL2 & SL9 & SL10 & SL11 & SL13 --> SL14[SL14 Hardening & release readiness]
```

> **Stack baseline (ADR-0006, D-032).** SL0 starts from the committed Next.js 16 + shadcn/ui app (lane `arch-stack-nextjs-shadcn`): scripts, Vitest, Playwright + axe, `app/tokens.css`, 13 restyled shadcn components (including `native-select` for Sort and `toggle` for the `Map | List` switch) and the brand components. It adds the DB, migrations, demo seed and the demo shop page; it does not re-scaffold. SL2 loads MapLibre with `next/dynamic` in a Client Component. SL3 extends the baseline: checkbox, radio, switch, badge, skeleton, dropdown menu, combobox, textarea, form, pagination, alert, `next/font/local` fonts, the real nav and footer. Then it removes or replaces `/design-system`. No theme switch: dark mode follows the system.

| Slice | Demonstrable behaviour | FRs | Seams / journeys | Blocked by |
|---|---|---|---|---|
| **SL0 Walking skeleton** | `pnpm dev` from a clean checkout. Migrations + `db:seed:demo`. `/shops/demo-print-house-01` renders SSR with capability rows, provision and evidence labels, "Not provided", and a **safe website link** (`rel`, validated scheme). `pnpm check` green. The demo-mode guard fails a production build. | 013 (render), 014 (SSR core), 015, 037, 049 (part), 050, FR-054 (gazetteer table) | S4 (part), S6 (part), S8 | — |
| **SL1 Discovery list** | `/explore` SSR list with a native GET filter form (works with JS off): parser chips, AND/OR facets, in-house, ranking, URL round-trip, zero-result state with reset + nominate CTA, capped `/api/shops`. Owns journey **J1** (Ghent → offset → profile → safe website). Cards carry the release-critical **View profile** action, plus a separate website action when a verified website exists (FR-009, FR-013). | 006–008, 010, 011, 013 (cards), 045, 046 | S1, S7 J1/J4 | SL0 |
| **SL2 Map enhancement** | MapLibre lazy-loaded behind the static plate. List ↔ map sync. Server aggregates above 500 points. Phone map-first + results sheet per D-026 / COMPONENT-STATES §3a (snaps, gestures + non-gesture controls, scroll containment, view switch without re-init, session memory). Opt-in geolocation (rounded). Tiles-down banner, list unaffected. Profile mini-map (FR-014 map location).<br>**D-025 follow-ups:**<br>• Landscape side panel (D-031, COMPONENT-STATES §3a): 844×390 / 667×375 / 740×360, rotation keeps state. The prototype choices in §3a are to be confirmed (compact card, full-view threshold, split with neither button pressed). The prototype checks these in renders: emulated safe-area insets (`?insets=`), browser-chrome heights with the full-map/full-list fallback, map failure. The app still has to verify them, plus real notches and dynamic toolbars, empty states in landscape, short desktop windows, and real devices (SL14). Seam J10.<br>• D-028 viewport rule with the city-level note row and one-tap Zoom out.<br>• **Release-critical selected-shop journey:** marker → card → View profile / website, synced, keyboard and screen-reader accessible.<br>• Map quality: readable street and neighbourhood labels where the production basemap (DP-16) supports them, custom style, dominant markers, attribution. | 005, 009, 012, 014 (map), 047 | S1, S7 J2/J3/J8/J10 | SL1 |
| **SL3 Brand foundation** | Approved tokens/fonts (self-hosted), components with all states, header/nav/footer, maker credit, home hero with honest counts, applied to SL0–SL2 screens | 001–004, 030 | S7 J5/J6/J9, contrast script | SL0, **Gate A** |
| **SL4 Auth & roles** | Magic link via the local mail catcher, server-verified sessions, role-grant CLI, MFA for editor/admin, protected routes, RLS policies + public projection views, no account enumeration | 024, 049, FR-053 | S3 (part), S4, S11 | SL0 |
| **SL5 Nominations & corrections** | `/add-shop`, `/report/[id]` (correction / problem / privacy-removal types), dedupe candidates (domain, name, proximity, country), URL write validation, rate limits, editor queue, decisions with notes, revisions, audit | 013 (write), 020–023, 034 (part), 035 (part), FR-052 | S2, S9 (part) | SL4 |
| **SL6 Claims & owner dashboard** | Claim with evidence (private storage), competing-claim handling, editor decision, `/dashboard` proposals, truthful label downgrade, unclaim/delete request. Profile claim action (FR-014). | 014 (claim action), 025–029 | S3, S4 | SL5 |
| **SL7 Publishing lifecycle** | Publish/suppress/restore/merge. The 308/410/404 matrix with identical suppressed/non-existent responses. Slug history. Cache-tag invalidation. Sitemap and robots. A suppressed listing is gone everywhere. | 019, 035, 042 (part), 048, 049 | S6 | SL5 |
| **SL8 Media & rights** | Upload → magic-byte/size/dimension checks → EXIF strip → rights fields + `allowed_uses` → moderation → public bucket only after approval → branded placeholder otherwise | 016, 034 (media) | S5 (part) | SL6 |
| **SL9 OG & social exports** | Link-preview images (`opengraph-image` routes, outside `/api`) for home/city/capability/shop. Owner/editor export of 1080×1350, 1080×1920 and 1200×630 PNG/JPEG. Public text-only share card. Copy link / Web Share. Profile share action (FR-014 complete). | 014 (share action), 017, 018, 027, 040, 041 | S5 | SL3, SL7, SL8 |
| **SL10 Places & capabilities** | `/places/be/[city]` and `/capabilities/[slug]` with query-backed lists, approved intros from `content/`, thresholds, JSON-LD, sitemap entries, alias redirects | 039, 042 | S6 | SL1, SL3, SL7 |
| **SL11 Transparency & PREPTA** | `/about`, `/methodology` (ranking formula, label meanings, spotlight rules), `/press` kit, `/privacy` + `/terms` stubs marked "pending legal review" (with the maker credit), `/contact`, owner-only PREPTA panel behind config + approved content | 030–033, 043, 044 | S8, S9 | SL3, SL6 |
| **SL12 CSV import** | Upload → mapping → dry-run preview → per-row errors (incl. gazetteer/coordinate validation) and dedupe → approve with source/licence → rollback by batch | 036 | S10 | SL5, SL7 |
| **SL13 Ops reporting & retention** | Admin reporting (totals, unclaimed, latency, provenance coverage), stale queue, privacy-request SLA view, retention purge job | 034 (stale), 038, FR-051, FR-052 (SLA) | S2, S9 | SL6, SL12 |
| **SL14 Hardening** | Full axe + keyboard + VoiceOver notes, perf budgets measured on fixtures, security tests (XSS/SSRF/open redirect/role escalation), runbook, `.env.example`, deployment checklist, CI workflow file. **Real iOS and Android browser validation** (D-025): sheet gestures, panning, pinch zoom, search, filters, marker selection, map/list switching, landscape. Responsive screenshots and accessibility checks; observed limitations documented, never reported as passed. | 004, 045–050 | all | SL2, SL9, SL10, SL11, SL13 |

### Owner's ticket instructions (D-025, verbatim, 2026-10-30)
> ### 2. Convert remaining issues into implementation tickets
> Ensure the ticket system explicitly covers:
> **Landscape responsiveness**
> - Functional landscape layout for phones and tablets.
> - Map and results must remain accessible without overlapping controls.
> - Test short viewports and device safe areas.
> **Selected shop interaction**
> - A selected map marker reveals its corresponding shop.
> - The selected shop card offers a clear "View profile" action.
> - Where a verified public website is available, provide a separate external website action.
> - Synchronize marker and list selection.
> - Ensure keyboard and screen-reader accessibility.
> - Treat completing the map-to-shop journey as release-critical.
> **Map quality**
> - Display appropriately readable street and neighborhood labels where supported by the production basemap.
> - Maintain Print Shop Atlas's custom cartographic style.
> - Keep location markers visually prominent.
> - Preserve required geographic data attribution.
> - Do not confuse prototype data with production listing data.
> **Real-device validation**
> - Test on actual iOS and Android browsers before public launch.
> - Validate bottom-sheet gestures, map panning, pinch zoom, search, filters, marker selection and map/list switching.
> - Include responsive screenshot and accessibility checks.
> - Document observed limitations rather than claiming unperformed tests passed.
> ### 3. Generate implementation tickets
> … Requirements:
> - Preserve full FR-to-ticket traceability.
> - Establish dependency ordering.
> - Identify release-blocking functionality versus nonessential polish.
> - Include automated tests, security, SEO, privacy, moderation, data quality and performance in the implementation plan.
> - Keep all planning, decisions, ticket status and implementation evidence in Markdown.
> - Use the installed Matt Pocock skills for the established implementation and review workflow.
> ### 4. Execution principles
> - Prioritize complete, working user journeys over isolated UI components.
> - The landing page, map discovery, shop profile and shop claiming must work end-to-end.
> - Ensure PREPTA attribution remains transparent but unobtrusive.
> - Do not substitute static mockups for working functionality.
> - Do not perform production deployment without explicit approval.
> - Do not reopen approved brand decisions for minor implementation details.

### Remaining prototype weaknesses → slices (VISUAL-REVIEW round 2)
| Weakness | Slice / FR |
|---|---|
| Selected card has no actions (release-critical journey) | SL1 cards, SL2 map (FR-009, FR-013) |
| Landscape side panel (D-031) | SL2 (FR-005), real devices SL14 |
| `select=` deep link drops filters; camera and Back/forward not in the URL | SL1/SL2 (FR-008) |
| Markers outside the unobstructed box drawn as "··" and unlisted | SL2 (FR-009) |
| No street, water or short-phone labels; extract edge visible | SL2 with production tiles (DP-16, FR-009 map quality) |
| Page weight: explore 293 KB + 1.15 MB of prototype GeoJSON | SL2/SL14 performance budgets (FR-045–047) |
| Plate numbering differs; marker numbers mean list rank on explore but shop numbers elsewhere; placeholder truncates next to a chip | SL3 brand foundation |
| Real-tab favicon check at 1×/1.25×/1.5×/2× | SL3 (owner check meanwhile: `docs/brand/logo/favicon-test.html`) |
| Sparse share card for shops without confirmed capabilities | SL9; Claude's proposal for the owner: offer the share kit once ≥ 1 capability is confirmed |
| Real-device gestures, momentum, toolbars, notches; screen readers | SL14 |

### Release classification (Claude's proposal from the owner's D-025 instruction "Identify release-blocking functionality versus nonessential polish.")
- **Release-blocking:** every MUST in the spec (Gate B).
- **End-to-end first:** these journeys get end-to-end coverage before anything else. Owner: "The landing page, map discovery, shop profile and shop claiming must work end-to-end."
  - landing → map discovery → shop profile → claim (FR-001, 005–011, 014, 024–029);
  - the selected-shop journey (FR-009);
  - transparency and neutrality (FR-030–033, FR-043).
- **Cross-cutting, release-blocking, each with automated tests:**
  - security: FR-049, FR-053, S11;
  - privacy and rights: FR-012, FR-014 precision, FR-051, FR-052;
  - moderation: FR-020–023, FR-034, FR-035;
  - data quality: FR-015, FR-036–038, FR-054;
  - SEO: FR-039, FR-042, FR-045;
  - performance and failure modes: FR-046–048;
  - accessibility: FR-004.
- **Not release-blocking (polish):** the P3 items in `docs/brand/VISUAL-REVIEW.md` round 2 that no MUST covers, editorial extras, and LATER items (§9 of the spec).

Coverage: every FR-001–050 (and the proposed FR-051–054) appears in at least one slice. Multi-slice FRs list their part in each slice: FR-013 render/cards/write, and FR-014 SSR core/map/claim/share. **FR-014 is done only when SL9 lands.** Scenario mapping is in `SPEC-AUDIT.md` §7.

## 2. Suggested first demo (SL0 + SL1, brand-independent)

> With **JavaScript disabled**, open `http://localhost:3000/explore?q=Ghent&process=offset_sheetfed&inHouse=1`.
> - You see exactly **Demo Print House 01**, marked *In-house · Editor checked · 03 Sep 2026*.
> - Remove `inHouse=1` and Demo Offset Works 03 appears marked *Outsourced · Imported*.
> - The suppressed fixture D15 never appears.
> - Open the profile. Missing fields say "Not provided", and the website link carries `rel="noopener noreferrer"`.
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

- One ticket = one **new** lane: `but commit -b <ticket-slug> …`. Follow-up commits for that ticket (for example review fixes) stay on its lane.
- Run `/implement <ticket>` per ticket (not `/implement-spec`). TDD at the seams above, then `/code-review`.
- **Dependent tickets need their parent landed.** A child ticket that touches the parent's files would otherwise be forced to stack onto the parent's lane. So the rhythm is: finish ticket → checks + review → `but land <lane>` (per the owner's landing policy) → next ticket on a fresh lane.
- Independent tickets on the frontier (for example SL2 and SL4 once SL1 and SL0 are landed) can run as parallel lanes in the same workspace.
