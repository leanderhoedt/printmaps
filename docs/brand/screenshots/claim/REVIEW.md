# Claim-your-shop flow + owner dashboard — validation design review (Direction A)

**Page:** `docs/brand/validation/claim/claim.html`, one file with `?step=` modes:
`entry · signin · sent · failed · evidence · submitted · competing · rejected · dashboard · dashboard-unconfigured` (+ `?theme=dark`).
It shares `../profile/pages.css` and the system (`atlas.css`, `icons.svg`, `signatures.js`, not restyled). All content is ILLUSTRATIVE · DEMO DATA: the claim is for D10 Demo Quick Print 10 (no website and no public phone on record); the dashboard also lists D01. Emails use `demo.example`.

## Preview / reproduce

```sh
python3 -m http.server 8771 -d docs/brand
open "http://localhost:8771/validation/claim/claim.html?step=evidence"
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node docs/brand/tools/axe-check.mjs \
  "http://localhost:8771/validation/claim/claim.html?step=entry" …   # one URL per step; 7 views each
```

## Checks (actually run, 2026-10-30, after the fix pass)

| Check | Result |
|---|---|
| Screenshot runner (39 captures across profile + claim; overflow + failed requests per capture) | exit 0: 39/39 ok, no overflow, no failed requests |
| PNG signature + IHDR dimensions (script) | all valid; sizes below |
| `axe-check.mjs` over http: 10 claim states + 2 profiles + gone 404/410 = 14 pages × 7 views (1440/1280/768/390/360 light, 1440/390 dark) | **exit 0: 98/98 views ok, 0 violations, no overflow** |

## Screenshots (1440 and 390 for every state; full page where the state is taller than 900px)

| State | Desktop (verified) | Phone (390×844, verified) | Extra |
|---|---|---|---|
| entry | `claim-entry-1440.png` 1440×900 | `claim-entry-390.png` | — |
| signin | `claim-signin-1440.png` 1440×900 | `claim-signin-390.png` | — |
| sent | `claim-sent-1440.png` 1440×900 | `claim-sent-390.png` | — |
| failed | `claim-failed-1440.png` 1440×900 | `claim-failed-390.png` | — |
| evidence | `claim-evidence-1440.png` 1440×1959 (full) | `claim-evidence-390.png` | `-390-uploads.png`, `-390-consent.png` |
| submitted | `claim-submitted-1440.png` 1440×900 | `claim-submitted-390.png` | — |
| competing | `claim-competing-1440.png` 1440×900 | `claim-competing-390.png` | — |
| rejected | `claim-rejected-1440.png` 1440×900 | `claim-rejected-390.png` | — |
| dashboard (PREPTA panel configured) | `claim-dashboard-1440.png` 1440×1934 (full) | `claim-dashboard-390.png` | `-390-proposal.png`, `-390-panel.png`, `claim-dashboard-1440-dark.png` 1440×1934 |
| dashboard-unconfigured | `claim-dashboard-unconfigured-1440.png` 1440×1934 (full) | `claim-dashboard-unconfigured-390.png` | — |

## What the flow proves (requirement → where)

- **FR-025 / COPY §8, evidence options:**
  - Role.
  - Email at the shop's website domain (signal only; unavailable here because there is no website on record).
  - A private document (upload with rights/privacy note, progress, remove).
  - **A callback to the shop's public number on record.** We never call a number the claimant supplies (anti-hijack). It is unavailable here because D10 has none. **There is no input collecting a callback number.**
  - Something else, plus notes.
  - **Required** transactional consent and a **separate, unchecked** optional news box.
- **FR-024 / R-18:**
  - magic link, no password, placeholder `you@yourshop.example`;
  - the same message whether or not an account exists;
  - link sent has a resend countdown (disabled with reason);
  - **send failed is truthful:** "Nothing was sent".
- **Validation pattern:** an error summary linking to the field, plus a per-field error (`aria-invalid`, `aria-describedby`).
- **Review states** (COPY §8 wording, no time promises):
  - submitted: "An editor will review it. You'll get an email when there's a decision." Stepper: Requested → Evidence → Editor review → **Decision**.
  - competing claim: joint review, nothing changes publicly, the other claimant is not disclosed.
  - rejected: editor's reason + "You can reply with more evidence"; the last step is labelled **Decision** ("Not approved · 29 Oct 2026"); documents are deleted 90 days after the decision (FR-051 default).
- **FR-026 / FR-029:** owned shops with claim state. The proposal diff (Now → Proposed, "Pending review") says owner changes show as **Owner reported**.
- **FR-027 share kit:**
  - Instagram 1080×1350 and story 1080×1920 are the real `share-d01-*` PNGs (they carry "A project by PREPTA" and "ILLUSTRATIVE · DEMO DATA").
  - The 1200×630 link preview is the real `og-shop` render.
  - No marketing opt-in is needed.

## Where PREPTA appears (accurate)

- **Claim steps:**
  - the footer long attribution (COPY §2, verbatim);
  - one neutrality line on the **entry** step only: "Free. You never need PREPTA to claim, edit or be listed." The duplicate in the side panel ("Not linked to PREPTA…") was removed.
- **Owner dashboard:**
  - the **Provided by PREPTA** resource panel (FR-031) in the configured state only, using the test-only `https://prepta.example`;
  - the not-configured state renders nothing (a validation note explains);
  - the share-kit artwork carries its required small attribution.
  - The extra "A project by PREPTA" line in the dashboard sidebar was removed.
- **Header (phone menu only):** "A project by PREPTA" (system chrome).

## Fix pass (2026-10-30) and earlier iterations

Fix pass:
- Callback limited to the shop's public number on record; the callback-number input was removed.
- Removed "Usually within 5 working days", "Takes about 3 minutes" and the extra "Nothing on the public profile changes" line.
- COPY §8 submitted text; stepper last label "Decision"; rejected reason no longer cites a callback.
- Placeholder email; COPY §2 footer.
- Share-kit labels.
- Readable text ≥ 12px (share-card and diff labels were 11px). `.btn--sm` 44px on phones.

Earlier iterations:
1. Form-size select with invalid state.
2. Share-kit button alignment.
3. Rejected stepper order.
4. Inline `<code>` in notes.
5. Stepper container for the phone layout.
6. Stacked notice.
7. axe landmark on the dashboard sidebar.
8. Error-state title size.

## Candidates for atlas.css

The same list as `../profile/REVIEW.md`, plus:
- form-size `.field .select` with `[aria-invalid]`;
- `.option-card` including `.is-unavailable`;
- `.upload-row`;
- `.diff`;
- `.error-summary`;
- `.state-panel`;
- `.reason`;
- `.kit`.

## Limitations (honest)

- Static validation design. Forms only move to the next `?step=`. Upload, progress, resend countdown and copy are drawn states.
- The share-kit thumbnails are the social builder's real PNG renders. The production renderer (FR-040/041) is still to be built.
- Focus trapping, focus return, live-region timing and screen readers were not tested beyond axe.

## Self-evaluation

| Criterion | Assessment |
|---|---|
| Originality | Calm editorial forms with atlas details (contour field, catalogue numbers, stepper squares), not a SaaS wizard |
| Consistency | The same chrome, footer string, typography and components as the profiles and gallery. One primary action per view. |
| Readability | One question per step, plain verbs, full-sentence reasons, ≥ 12px text |
| Accessibility | axe 0 violations in 98 views (light + dark), linked errors, disabled-with-reason, ≥ 44px phone targets |
| Memorability | The "What claiming is not" panel and truthful failure states set a trustworthy tone |
| Print-industry relevance | Evidence a real shop has (register extract, invoice header). A callback only to the number on record. Owner reported vs editor checked carried into editing. |
| PREPTA credibility | One neutrality line, one optional labelled owner-area panel that disappears when unconfigured, and the footer attribution |

## D-025 P1 round (2026-10-30)

**Done:**
- **D10 (city-level):** the approximate-area circle is removed (ADR-0005 revised: "There is no area circle"). Only the dashed marker remains, at the Ghent reference point. Badge "City-level · no exact location", copy "Shown at city level. The exact address isn't public."
- No distance is shown on these pages. If one is added, it must read "≈ X km · approximate (city-level location)" for city-level listings.
- D01 keeps its exact pin.

**Dependency swap (done 2026-10-30):**
- The dashboard share kit (D01) now uses the social builder's real files:
  - `../../screenshots/social/share-d01-4x5-1080x1350.png` (Instagram post);
  - `share-d01-story-1080x1920.png` (story);
  - the existing `og-shop-1200x630.png` (link preview).
- Each "Download" link points at the same file. The HTML stand-ins and their CSS were deleted.
- The claim flow shows no map plate, so the street-plate swap only touches the profiles (see `../profile/REVIEW.md`).

**Re-shoot command (same job approach):**
```sh
python3 -m http.server 8771 -d docs/brand &      # sprite + plate need http
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node <scratch>/pc/shoot.mjs <scratch>/pc/jobs-all2.json   # 39 captures, logs overflow + failed requests
PW_CORE=… node docs/brand/tools/axe-check.mjs http://localhost:8771/validation/profile/profile-claimed.html …   # 14 pages × 7 views
```
`shoot.mjs` is a small playwright-core runner. Each job is `{url, out, w, h, full?, scrollTo?}`. It waits for fonts, takes a viewport or full-page capture, and fails on overflow or a failed request.
Results after the swap:
- Re-shoot: **exit 0, 39/39 ok**.
- axe, first run: **exit 1, 84/98 ok**. All 14 failures were `nested-interactive [serious]` on `.atlas-map` (2 profiles × 7 views), because the OSM credit link sat inside the `role="img"` map.
- Fix: `role="img"` and its `aria-label` moved to an inner `.plate-art` (plate + marker). The badge and the linked credit are siblings outside it.
- After the fix: re-shoot **exit 0, 39/39 ok** (same dimensions); axe **exit 0, 98/98 views ok, 0 violations, no overflow**. Plate crops (1440 light/dark) show the D01 pin, the D10 dashed marker, the badge and the linked credit.
