# Component States — Print Shop Atlas (Direction A)

**Status:** Final specification for validation designs and implementation (ADR-0003).
- **Visual reference:** `docs/brand/system/components.html` (renders every state; added in the `brand-system-validation` lane).
- **Shared CSS:** `docs/brand/system/atlas.css` (same lane).
- **Tokens:** `DESIGN-TOKENS.md`. **Copy:** `COPY.md`.

**Universal rules.** Unless a row says otherwise, these apply to every interactive component:
- **focus-visible:** 3px `--focus` ring, 2px offset; never removed.
- **disabled:** `aria-disabled="true"` + reason text, 40% opacity, no hover.
- **loading:** width locked, inline 16px spinner (static under reduced motion), and a polite `role="status"` message.
- **Targets:** ≥ 44×44px touch targets on phones, ≥ 40px on desktop.
- **No colour-only meaning:** every state also changes shape, weight, icon or text.

## 1. Actions

| Component | Default | Hover | Pressed / selected | Loading | Error / empty | A11y |
|---|---|---|---|---|---|---|
| Primary button | `--vermillion-ink` fill, white 15px/600 label, `--r-control` | 8% darker | inset 1px ink | "Searching…" + spinner | — | `<button>`; one primary per view |
| Secondary button | panel fill, 1.5px ink border | paper fill | ink fill, paper label | same | — | — |
| Ghost / text link | ink, underline on hover | underline | — | — | — | Links that navigate are `<a>` |
| Danger (admin) | `--error` border + label | error fill, white label | — | — | Confirm dialog for destructive actions | — |
| Icon button (map, close) | 44px square, panel, 1px line | ink border | ink fill | — | — | `aria-label` required |

## 2. Search and filters

| Component | States and behaviour |
|---|---|
| Search combobox | Visible label above. The compact `/explore` bar keeps a **visible** inline label ("Search") at the left of the field. There is no visually-hidden-only label. 1.5px ink border, 56px tall (hero 60px). Parsed parts render as removable chips inside the field (`Ghent ✕`). Debounce 250ms. **Suggestions** list places, processes and shops with type labels. *Process chips and suggestions depend on AM-16 (D-023, pending). Without it, suggestions cover shops, places and postal codes only.* Arrow keys move; Enter selects; Esc closes. **Empty:** "No match. Add a shop?". **Error:** inline message linked via `aria-describedby`. `role="combobox"` + `aria-expanded` + `aria-activedescendant`. |
| Filter chip (facet value) | Off: panel + 1px line, capsule. On: ink fill, paper label, ✓ glyph, `aria-pressed="true"`. Disabled: dashed border + "No shops yet". Count shown when known. |
| Applied pill | Sage fill, ink label, ✕ button named "Remove {value} filter". "Clear all" is a text button. |
| In-house switch | `role="switch"` + `aria-checked`, with the label "In-house only" and help text (COPY §5). |
| Segmented control (List / Map) | Two options, the active one ink-filled. `role="tablist"` semantics are not used; it is a pair of `aria-pressed` buttons that also update `view=` in the URL. |
| Filter sheet (phone) | Full-height sheet: grouped chips, sticky footer "Reset" + "Show {n} shops" (live count). Focus trapped; Esc and close return focus to the trigger. |
| Sort select | Native `<select>`, styled, with the label "Sort". Options: Relevance · Distance · Name. |

## 3. Results and map

| Component | States and behaviour |
|---|---|
| Directory card | Default: panel, 1px line, `--r-card`, list-position number badge, name (display 20px), city line, ≤ 3 capabilities with provision mark + word + evidence label, actions. Hover: ink border. **Selected:** `--panel-2` + 4px `--vermillion-ink` left rule + `aria-current="true"`. Whole card is one link target with a nested website link. **Skeleton:** 3 bars, no shimmer under reduced motion. |
| Marker (S1) | Default ink label 28×22. Hover/focus: paper inner ring + focus ring. **Selected:** 34×26 `--vermillion-ink`, white numeral, ink outline, `--vermillion` halo (pulse only without reduced motion). Accessible name: "{n}. {shop name}, {city}". |
| Approximate marker (`location_precision=city`, FR-014) | No point pin. A **dashed-outline** numbered label at the place centroid plus a faint dashed approximate-area circle. Popover and card say "Shown at city level. The exact address isn't public." `hidden` shops appear in the list only. |
| Cluster | Cobalt circle 32/40/48 with the real count. Activating zooms to its expansion. At max zoom it opens a list popover, so co-located shops stay reachable. |
| Popover | Panel, `--e-1`, 280px: name, city, top 2 capabilities, "View profile". Escaped text only. Esc closes and returns focus to the marker. |
| Bottom sheet (phone map) | Detents: peek (120px) · half (≈ 50vh; *proposed* phone default for `/explore` and landing, D-026 / CONSISTENCY-AUDIT K-04. Until approved, `/explore` opens list-first) · full. Drag handle plus explicit buttons ("Show list", "Show map"). Focus order: search → filters → sheet list → map. |
| Map controls | Zoom +/− (44px), "Use my location" (permission requested only on press), "Update results when the map moves" checkbox, scale bar, **attribution always visible** (provider text). MapLibre `.maplibregl-ctrl*` is restyled to these tokens. |
| Map loading | The static atlas plate (SVG) shows immediately as the LCP element. The live map fades in when ready (instant under reduced motion), with a status message "Loading map…". |
| Map unavailable | Banner "Map unavailable right now. The list still works…" over the static plate. The list keeps working. |
| Empty results | Contour-field illustration, "No perfect match.", plus [Clear filters] [Add a shop]. |
| Result count / live status | `role="status"`: "{n} shops match in {place}". Updates are announced once per settle. |
| Pagination | "Show more" button (cursor), and the count of shown vs total. |

## 4. Profile and provenance

| Component | States and behaviour |
|---|---|
| Masthead | Crop-mark frame (≥ 1024px), catalogue number `No. 001`, H1 name, location-precision line, actions (Visit website primary · Share · Suggest a correction). |
| Status signals | Two **separate** cards: "Owner claimed · since {date}" (or the unclaimed CTA card) and "Capabilities reviewed: {n} of {m} · {date}". Never merged. |
| Capability table | Columns: Capability · Group · Provision (mark + word) · Evidence (label + date). On phones it becomes stacked definition rows. Legend under the table. |
| Evidence label | Mono 12px uppercase text plus an info trigger that opens a tooltip (focusable, Esc closes) with COPY §6 wording. |
| Missing data | "Not provided" in italic muted. Never a dash or empty cell. |
| Location block | `exact`: pin on a mini plate. `city`: dashed approximate-area circle, no pin. `hidden`: no map, text only. |
| Media | Approved photos with credit and alt text. Otherwise the branded placeholder (crop marks + location point + "No photos yet"). |
| Sources and freshness | Dated log of evidence events, plus the freshness note with "Suggest a correction". |
| Share panel | Copy link (toast "Link copied"), native Share where supported, "Download share image (PNG)" with a preview thumbnail and help text. |

## 5. Claim flow and owner area

| Component | States |
|---|---|
| Claim entry card | Unclaimed CTA on the profile. Explains that claiming is not a quality seal. |
| Magic-link form | Default → sending (button loading) → **sent** (inbox illustration, resend after 60s) → **failed** (truthful error, nothing marked sent). No account enumeration: the same message whether or not the address exists. |
| Evidence form | Role (select), evidence options as checkbox cards, private file upload (type, size, rights note, progress, remove), phone-callback option, notes. Consent: required transactional box, plus a separate **unchecked** optional news box. Validation errors are linked per field, with a summary at the top on submit. |
| Claim progress stepper | Requested → Evidence → Editor review → Decision. Current step: `--vermillion-ink` + white numeral. Done: ink ✓. Rejected: error colour + reason. |
| Competing-claim notice | Sage band explaining joint review. No public change. |
| Owner dashboard | Owned shops list (claim state, pending proposals), proposal diff view (before/after, "Pending review" badge), share kit, **Provided by PREPTA** resource panel (configured state; the unconfigured state renders nothing). |
| Moderation status badge (admin) | Pending (outline) · Published (ink fill) · Rejected (error outline) · Suppressed (sage + "Hidden from public") · Stale (dashed). Always text plus shape. |

## 6. Feedback and chrome

| Component | States |
|---|---|
| Toast | Ink fill, paper text, bottom-left (bottom-centre on phones), auto-dismiss after 5s except errors; `role="status"`, or `role="alert"` for errors. |
| Error banner | `--error` left rule, an icon and plain text plus a recovery action. |
| Rate-limit notice | Human-readable cooldown ("Try again in 2 minutes"). Never reveals abuse signals. |
| Modal / dialog | `--e-2`, focus trap, labelled title, Esc closes, focus returns to the trigger. |
| Header / nav | Desktop: lockup (mark + wordmark) · Explore · About · Add a shop · "For shop owners" (secondary button). Phone: lockup + Menu button opening a full-height sheet. Active route underlined in `--vermillion-ink`. |
| Footer | Sample stripe, lockup, long attribution, links. |
| Attribution | "A project by PREPTA" in Plex Sans 13–14px muted. A link only when configured. |
| Image placeholder | Paper, crop marks, location point, label. Never fake photography. |
| Social export preview | Thumbnail of the exact PNG to be downloaded, plus size label ("1080×1350 PNG"). |
