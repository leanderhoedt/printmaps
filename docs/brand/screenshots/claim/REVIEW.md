# Claim-your-shop flow + owner dashboard — validation design review (Direction A)

**Page:** `docs/brand/validation/claim/claim.html`, one file with `?step=` modes:
`entry · signin · sent · failed · evidence · submitted · competing · rejected · dashboard · dashboard-unconfigured` (+ `?theme=dark`).
It shares `../profile/pages.css` and the system (`atlas.css`, `icons.svg`, `signatures.js`). All content is ILLUSTRATIVE · DEMO DATA: the claim is for D10 Demo Quick Print 10, and the dashboard also lists D01. Emails use `demo.example`.

## Preview / reproduce

```sh
python3 -m http.server 8771 -d docs/brand
open "http://localhost:8771/validation/claim/claim.html?step=evidence"
PW_CORE=<scratch>/pw/node_modules/playwright-core/index.mjs node docs/brand/tools/axe-check.mjs \
  "http://localhost:8771/validation/claim/claim.html?step=entry" … (one URL per step)
```

## Checks (actually run, 2026-10-30)

| Check | Result |
|---|---|
| Screenshot runner (25 claim captures; overflow + failed requests per capture) | exit 0: no overflow, no failed requests |
| PNG signature + IHDR dimensions (script) | all valid; sizes below |
| `axe-check.mjs`, 10 steps × 16 views (light + dark; 1440/1080/768/390/360) | First run: 32 failures, all `landmark-complementary-is-top-level` on the dashboard sidebar (an `aside` inside a labelled section). Fixed (plain container). **Final run (AXE-FINAL), all 12 pages = 2 profiles + 10 claim states × 16 views: exit 0, 192/192 ok, 0 violations, no overflow.** |

## Screenshots (1440 and 390 for every state; full page where the state is taller than 900px)

| State | Desktop | Phone | Extra |
|---|---|---|---|
| entry | `claim-entry-1440.png` (1440×900) | `claim-entry-390.png` | — |
| signin | `claim-signin-1440.png` | `claim-signin-390.png` | — |
| sent | `claim-sent-1440.png` | `claim-sent-390.png` | — |
| failed | `claim-failed-1440.png` | `claim-failed-390.png` | — |
| evidence | `claim-evidence-1440.png` (full, 1440×2061) | `claim-evidence-390.png` | `-390-uploads.png`, `-390-consent.png` |
| submitted | `claim-submitted-1440.png` | `claim-submitted-390.png` | — |
| competing | `claim-competing-1440.png` | `claim-competing-390.png` | — |
| rejected | `claim-rejected-1440.png` | `claim-rejected-390.png` | — |
| dashboard (PREPTA panel configured) | `claim-dashboard-1440.png` (full, 1440×1949) | `claim-dashboard-390.png` | `-390-proposal.png`, `-390-panel.png`, `claim-dashboard-1440-dark.png` (full, 1440×1949) |
| dashboard-unconfigured | `claim-dashboard-unconfigured-1440.png` (full, 1440×1949) | `claim-dashboard-unconfigured-390.png` | — |

All phone captures are 390×844 (verified).

## What the flow proves (requirement → where)

- **FR-025, COPY §8:**
  - entry explains what claiming is **not**: no quality seal, no capability check, no PREPTA link;
  - the evidence form offers role, evidence option cards, private document upload (with rights/privacy note, progress and remove), private callback number and notes;
  - **required transactional consent + separate UNCHECKED optional news** (spec §6 "marketing opt-in separate and unchecked by default").
- **FR-024 / R-18:** magic link, no password. The same message whether or not an account exists. Link sent has a resend countdown (disabled with reason). **Send failed is truthful:** "Nothing was sent", never marked sent before provider ack (03 §State and failure handling).
- **Validation pattern:** error summary at the top linking to the field, plus a per-field error (`aria-invalid`, `aria-describedby`).
- **Review states:**
  - submitted: stepper Requested → Evidence → Editor review → Decision;
  - competing claim: joint review, nothing changes publicly, other claimant not disclosed;
  - rejected: editor's reason, reply to reopen, documents deleted 90 days after the decision (FR-051 default).
- **FR-026 / FR-029:** the dashboard lists owned shops with claim state. The proposal diff (Now → Proposed, "Pending review") states that owner changes show as **Owner reported** and only an editor check shows **Editor checked**.
- **FR-027:** share kit with 1080×1350, 1080×1920 and 1200×630 downloads. No marketing opt-in needed. Logo only with rights.
- **FR-031 / ADR-0003 "contextual PREPTA discovery without sacrificing credibility":**
  - the only PREPTA surface is the owner-area panel, labelled **Provided by PREPTA**: optional, and never needed to claim, edit or publish;
  - the configured state uses the test-only `https://prepta.example`;
  - the **not-configured state renders nothing**: no empty slot (a validation note explains).
  - Nothing PREPTA appears in the claim steps beyond the footer attribution.

## Iterations (render → fix)

1. The role `<select>` showed no invalid state and was thinner than inputs. A form-size select variant with an invalid style was added.
2. Share-kit download buttons misaligned (longer caption). Captions shortened.
3. The rejected stepper read "Not approved" before "Decision". It is now Requested ✓ → Evidence ✓ → Editor review ✓ → Not approved.
4. Inline `<code>` in validation notes broke into its own row (grid container). Notes are now block flow.
5. On phones the stepper stayed four cramped columns: the atlas container query had no container ancestor. Fixed with `container-type` on the card.
6. Long `.notice` messages wrapped under the icon. Fixed with the stacked notice variant.
7. axe `landmark-complementary-is-top-level` on the dashboard sidebar. Fixed: it is now a plain container inside main.
8. The failed-send title rendered at display size inside the error box, because `.claim-main h1` out-specified `.error-state__title`. It is now scoped to 24px.

## Candidates for atlas.css

Same list as `../profile/REVIEW.md`, plus:
- the form-size `.field .select` with `[aria-invalid]` styling;
- `.option-card` (checkbox cards);
- `.upload-row` (file row with progress);
- `.diff` (proposal before/after);
- `.error-summary`;
- `.state-panel`;
- `.reason`;
- `.kit` (share-kit grid).

## Limitations (honest)

- Static validation design. Forms don't submit beyond moving to the next `?step=`. Upload, progress, resend countdown and copy are drawn states, not behaviour.
- The 4:5 and 9:16 share-kit thumbnails are HTML stand-ins for the renderer output. Only the 1200×630 link preview is a real render (from the social fork).
- Focus trapping, focus return, live-region timing and screen-reader output were not tested beyond axe.

## Self-evaluation

| Criterion | Assessment |
|---|---|
| Originality | Calm editorial forms with atlas details (contour field, catalogue numbers, stepper squares). Not a SaaS onboarding wizard. |
| Consistency | Same chrome, typography and components as profile and gallery. One primary action per view. |
| Readability | One question per step. Plain verbs ("Start claim", "Submit claim", "Reply with more evidence"). Reasons in full sentences. |
| Accessibility | Error summary + linked field errors, labelled controls, disabled-with-reason, ≥ 44px targets. axe: 0 violations in 160 claim-state views (light + dark). |
| Memorability | The "What claiming is not" panel and truthful failure states set the tone of a trustworthy resource. |
| Print-industry relevance | Evidence a real shop has (register extract, invoice header, callback). Owner reported vs editor checked carried into the edit flow. |
| PREPTA credibility | A single, labelled, optional owner-area panel that disappears entirely when unconfigured. |

## Post-review fix (Claude, 2026-10-30)
- Demo timeline dates moved so none is later than 29 Oct 2026. Future dates (e.g. "since 04 Nov 2026") read as bugs. Re-shot 13 captures (submitted, competing, rejected, dashboard, dashboard-unconfigured; 1440/390, dark and scrolled variants) from the same job list on port 8790. Dimensions unchanged and verified.
