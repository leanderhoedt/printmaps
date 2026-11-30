# Component States: Print Shop Atlas (Direction A)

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
| Primary button | `--vermillion-ink` fill, `--on-accent` label 16px/600, `--r-control`; 48px (sm 40, lg 56) | 14% `--ink` mixed into the fill | 22% `--ink` mix plus a 2px inset `rgb(0 0 0 / .24)` top shadow | "Searching…" + 16px spinner, `aria-busy="true"` | - | `<button>`; one primary per view |
| Secondary button | panel fill, 1px `--ink` border and label | `--hover-tint` fill | ink fill, paper label (also `aria-pressed="true"`) | same | - | - |
| Ghost / text link | ink label, always underlined (1px, 4px offset), 8px side padding | underline 2px | label turns `--vermillion-ink` | - | - | Links that navigate are `<a>` |
| Danger (admin) | panel fill, 1px `--error` border and label | `--error` fill, `--panel` label | 18% `--ink` mixed into `--error`, `--panel` label | - | Confirm dialog for destructive actions | - |
| Icon button (map, close) | 44px square, panel, 1px `--line` | `--hover-tint` fill, `--ink` border | ink fill, ink border, paper icon | - | - | `aria-label` required |

Values follow `docs/brand/system/atlas.css`, which D-025 approved (02-BRAND-SYSTEM "Tailwind and shadcn/ui integration", rule 7). Disabled (all buttons): `aria-disabled="true"` plus visible reason text, 40% opacity, no hover, still focusable, activation blocked. `sm` grows to 44px on coarse pointers and at ≤767px.

## 2. Search and filters

| Component | States and behaviour |
|---|---|
| Search combobox | Visible label above. The compact `/explore` bar keeps a **visible** inline label ("Search") at the left of the field. The landing uses the same inline label on phones narrower than 375px or shorter than 700px. There is no visually-hidden-only label. 1.5px ink border, 56px tall (hero 60px). Parsed parts render as removable chips (`Digital ✕`), below the field since D-060 (2026-11-10, see below); a place is the box's text. Debounce 250ms. **Suggestions** list places, processes and shops with type labels. *Process/finishing chips and suggestions per AM-16 (approved 2026-10-30): EN/NL/FR terms and synonyms map to canonical taxonomy IDs. A match filters by recorded capability and never implies verification.* Arrow keys move; Enter selects; Esc closes. **Empty:** "No match. Add a shop?". **Error:** inline message linked via `aria-describedby`. `role="combobox"` + `aria-expanded` + `aria-activedescendant`. *Ticket 19 (2026-11-10, Claude's implementation; the owner may change it): the box reads a place, specialties (exact EN labels, group labels and reviewed NL/FR aliases only) and name text. **Departure approved by the owner on 2026-11-10 (D-060):** parsed parts are not chips inside the field. The place shows as the box's text and as the searched place, specialties become the applied pills under the box (the same removable filters the filter form sets, each with its "Remove {value} filter" button), and a notice offers the same words as a shop name; chips inside a text field would give the one box a second focus and editing model. The approval's conditions: input semantics and keyboard interaction kept; each chip removable; the search understandable after recognition (the notice says what was read and offers the name search); URL state and screen-reader announcements kept; no layout jump or overlap on phones. The visible label is a `<label for>`; `aria-expanded` follows the list; `aria-controls` points at the list, and `aria-activedescendant` at its active option only while it shows. The first option searches the text as typed and is chosen again with every key typed; with no suggestion, "No match. Add a shop?" is an option (a listbox holds options only). Home and End move the caret. Without JavaScript the form submits the same text.* |
| Filter chip (facet value) | Off: panel + 1px line, capsule. On: ink fill, paper label, ✓ glyph, `aria-pressed="true"`. Disabled: dashed border + "No shops yet". Count shown when known. |
| Applied pill | Sage fill, ink label, ✕ button named "Remove {value} filter". "Clear all" is a text button. |
| In-house switch | `role="switch"` + `aria-checked`, with the label "In-house only" and help text (COPY §5). |
| Segmented control (List / Map) | Two options, the active one ink-filled. In the landscape split view (D-031) neither option is pressed, because both views show (prototype choice, §3a). `role="tablist"` semantics are not used; it is a pair of `aria-pressed` buttons that also update `view=` in the URL. |
| Filter sheet (phone) | Full-height sheet: grouped chips, sticky footer "Reset" + "Show {n} shops" (live count). Focus trapped; Esc and close return focus to the trigger. |
| Sort select | Native `<select>`, styled, with the label "Sort". Options: Relevance · Distance · Name. |

## 3. Results and map

| Component | States and behaviour |
|---|---|
| Directory card | Default: panel, 1px line, `--r-card`, list-position number badge, name (display 20px), city line, ≤ 3 capabilities with provision mark + word + evidence label, actions. Hover: ink border. **Selected:** `--panel-2` + 4px `--vermillion-ink` left rule + `aria-current="true"`. Whole card is one link target with a nested website link. **Skeleton:** 3 bars, no shimmer under reduced motion. |
| Marker (S1) | Default ink label 28×22. Hover/focus: paper inner ring + focus ring. **Selected:** 34×26 `--vermillion-ink`, white numeral, ink outline, `--vermillion` halo (pulse only without reduced motion). Accessible name: "{n}. {shop name}, {city}". |
| Approximate marker (`location_precision=city`, FR-014) | No point pin. A **dashed-outline** numbered label at the place's reference point. **No area circle**: its size would imply a precision we don't have. Popover and card say "Shown at city level. The exact address isn't public." plus "≈ {distance} · approximate (city-level location)". `hidden` shops appear in the list only. Confirmed (D-028, ADR-0005 §5, 2026-10-30): the marker shows, and the shop counts "in this view", only while the visible map covers ≥ 25% of the municipality's land area. Closer in, a list note replaces it: "1 more shop in {place} is listed at city level. Zoom out to include it." A new search, a `select=` link or picking the shop frames the map so it is included (owner clarification 1). |
| Cluster | Ink circle 32/40/48 with the real count in paper (D-025 P1 #5; cobalt pulled the eye away from the vermilion selection). Activating zooms to its expansion. At max zoom it opens a list popover, so co-located shops stay reachable. |
| Popover | Panel, `--e-1`, 280px: name, city, top 2 capabilities, "View profile". Escaped text only. Esc closes and returns focus to the marker. |
| Bottom sheet (phone map) | Detents: peek (sized to the count + first card edge, about 110–120px) · half (≈ 50vh; the phone default for `/explore` and landing, D-026 approved; full spec in §3a) · near-full. Drag handle ("Resize results") plus the floating `Map \| List` switch. (The "Hide list" button is desktop/tablet only.) Focus order: search → filters → view switch → results list → map. Snap names: peek · half · near-full (§3a). |
| Map controls | Zoom +/− (44px), "Use my location" (permission requested only on press), "Update results when the map moves" checkbox, scale bar, **attribution always visible** (provider text). MapLibre `.maplibregl-ctrl*` is restyled to these tokens. **Phones:** zoom and locate stack on the right edge, or sit in the `Map \| List` row on screens narrower than 375px or shorter than 700px and at near-full. There is no scale bar, and no "Update results" checkbox because the list always follows the view. Framing and the "in this view" count use only the unobstructed map: below the switch row, above the attribution, left of the controls. |
| Map loading | The static atlas plate (SVG) shows immediately as the LCP element. The live map fades in when ready (instant under reduced motion), with a status message "Loading map…". |
| Map unavailable | Banner "Map unavailable right now. The list still works…" over the static plate. The list keeps working. |
| Empty results | Contour-field illustration, "No perfect match.", plus [Clear filters] [Add a shop]. |
| Result count / live status | `role="status"`: "{n} shops match in this view" (COPY §5). Updates are announced once per settle. |
| Pagination | "Show more" button (cursor), and the count of shown vs total. *Ticket 91 (D-051; the behaviour below is Claude's draft, for the owner): **Show more** is a link to the next cursor page, so without JavaScript it opens that page ("Showing 51–100 of 140", **Back to the start**); with JavaScript it appends the page in place: focus moves to the first new card (the list scrolls inside the phone sheet, the page stays), "{n} more shops shown, {from} to {to}." is announced, the map shows every shown card, the link and history follow each page (Back and Forward show the list as it was; a reload shows the page in the link). A new search starts over.* |

## 3a. Map-first phone experience (D-026 and D-031, approved 2026-10-30)

> Owner, 2026-10-30 (excerpt, verbatim): "Open directly on the interactive map with a half-height results bottom sheet. … Support three snap positions: collapsed preview, half-height and nearly full-screen. Allow natural swipe gestures and provide an accessible non-gesture alternative. Scrolling the shop list must not accidentally pan the map. … Avoid hiding important map controls behind the sheet. … Provide a clearly visible option to switch between map and list views. Preserve the current search, filters and map position when switching. … Test at 320px, 375px, 390px and 430px widths, including short-height devices, landscape orientation and browser safe areas."

| Topic | Required behaviour |
|---|---|
| Default | `/explore` and the landing open on the live map with the results sheet at **half**. The sheet header shows the result count, and the first cards preview nearby shops. Search and a **Filters** button (with the applied-filter count) share one row above the map, so search and the essential filters stay easily accessible. On phones the process chips and In-house only live in the Filters sheet. At half the map band is ≥ 45% of the screen on phones 812px tall and taller, and ≥ 40% on short phones up to 700px tall (D-025 P1 #2). The landing adds a compact H1 over the map. |
| Snap positions | **Peek** (collapsed preview: count + first card edge), **half**, **near-full** (map still visible as a strip under the header). Respect `env(safe-area-inset-bottom)`. |
| Gestures | Natural drag/swipe on the handle and sheet header with velocity-based snapping. Non-gesture alternative: the focusable handle "Resize results" (tap, Enter or Space cycles; arrow keys move between snaps) and the `Map \| List` switch. |
| Scroll containment | Scrolling the list never pans the map (`overscroll-behavior: contain`; map gestures disabled under the sheet). The map pans with one finger only outside the sheet. Page scroll is never trapped. |
| Sync | Tapping a marker scrolls its card into view in the sheet (opening the sheet to at least half) and marks it `aria-current`. Tapping a card highlights its marker and recentres only if the marker is off-screen. |
| Controls | Zoom, locate and attribution are always above the sheet's current top edge (they move with the snaps), never covered. Zoom and locate stack on the right edge, or join the `Map \| List` row on screens narrower than 375px or shorter than 700px and at near-full. They must not cover markers in the default framings (§3 Map controls). |
| View switch | A visible `Map \| List` segmented switch ("Show results as") floats on the map. **List** raises the sheet to near-full; **Map** returns it to half. It keeps query, filters, selection and map position. The map instance is never re-initialised. The `view` lives in the URL, and the page's memory keeps it through the visit's next navigations (a search carries it in its link) unless the URL sets `view` explicitly. A page load without `view` (a fresh link) opens map-first, as the server lays it out, so nothing switches after the first paint (owner, 2026-11-22, R-103). |
| States | Loading (static plate + "Loading map…"), empty ("No perfect match." + Clear filters / Add a shop), map unavailable (full list + banner), slow network (list first, map later), location denied (manual city input). |
| Motion | Snaps animate over 200ms with the brand easing. With reduced motion they jump instantly, and the selected marker has no pulse. |
| Accessibility | Focus order: search → filters → view switch → results list → map. Every map action has a list equivalent. Live-region count. Markers have accessible names. |
| Short height (portrait) | Still a bottom sheet opening at half. Snap heights scale with the viewport: the map band at half stays ≥ 40%. The prototype sizes half for 44% unless that would hide the first card's title row, and measures 42–44% at 320×568 and 375×560. At half the count and at least the first card's title row stay visible, at peek the count and the first card's top edge. Controls stay above the sheet edge. |
| Landscape phones (D-031, approved 2026-10-30) | Owner (verbatim): "I approve **Option 1: Side panel for landscape phones**, with these refinements.<br>1. Use a compact, scrollable results panel on the left and the interactive map on the right.<br>2. Keep the map visually dominant, ideally occupying at least 60% of the available content width when feasible.<br>3. Reduce header height in landscape. Avoid stacking navigation, search, filters and other controls vertically.<br>4. Preserve the existing Map/List switch, allowing users to expand either view when necessary.<br>5. Keep search and filters accessible without consuming excessive vertical space.<br>6. Preserve map position, selected shop, filters and search query when rotating between portrait and landscape.<br>7. Support short-height screens such as 844×390, 667×375 and 740×360, including safe areas and browser chrome.<br>8. Avoid overlapping map controls, shop cards or navigation.<br>9. Ensure the left panel scrolls independently without interfering with map gestures.<br>10. Use actual available viewport dimensions rather than relying solely on a tablet breakpoint. If both panels cannot remain usable, provide accessible full-map and full-list views."<br>**Trigger:** landscape orientation with a short viewport (height ≤ 500px), whatever the width. Short portrait phones such as 375×560 keep the bottom sheet (row above).<br>**Prototype reference: Claude's implementation choices, not owner decisions.** SL2 confirms or changes them. Validated in renders on 2026-10-30:<br>• panel `clamp(248px, 34vw, 320px)` plus the left safe-area inset. On the landing the search row comes first, then the compact H1 (`min(var(--fs-h3), 2.3vw)`), then the list, which scrolls on its own. The DOM order stays H1 first;<br>• header 48px; Filters (icon, count badge) and `Map \| List` sit on the map, in one row with the search;<br>• in the split view neither option is pressed. List widens the list (2 columns), Map hides the panel (the count stays in the accessibility tree, so updates are still announced), and tapping the active button again restores the split. The session remembers the view shown;<br>• compact cards in the split panel: name and place on one line each (ellipsis), the distance, the first capability (ellipsis) with its provision, its evidence label below, and the city-level note for city-level shops (FR-006, D-028 clarification 2). List shows full cards;<br>• full views when both panels can't stay usable (refinement 10): the split needs the count plus the first card down to its capability and provision in the panel, and ≥ 150px of unobstructed map height. The evidence label may need a scroll (the landing at 740×360). Below that, landscape opens on the full map and `Map \| List` switches between full views without moving the camera;<br>• the search row is 48px rather than 56px (owner refinements 3 and 5);<br>• a tapped marker highlights its card;<br>• one-finger pan only for touch pointers; a mouse keeps cooperative gestures (Ctrl/⌘ + wheel zooms, the wheel scrolls the page);<br>• safe areas through `--inset-l`, `--inset-r` and `--inset-b` (from `env(safe-area-inset-*)`). `?insets=L,R,B` emulates them in a desktop browser;<br>• map 66% / 63% / 66% of the width at 844 / 667 / 740. |
| Sheet touch containment | A drag on any part of the sheet (list, empty states, notice, short list) never scrolls the page. Content below the shell stays reachable by dragging on the header or search area, by keyboard, and through the footer links. |
| Validation matrix | 320, 360, 375, 390, 430 widths; 375×560 short height; landscape 844×390, 667×375 and 740×360 (side panel); rotation with state kept; real iOS and Android browsers before launch; safe-area insets (test hook); gesture, transition, loading, empty, error (map and results fetch) states; phone keyboard and screen-reader order (TEST-SEAMS J10). |

## 4. Profile and provenance

| Component | States and behaviour |
|---|---|
| Masthead | Crop-mark frame (≥ 1024px), catalogue number `No. 001`, H1 name, location-precision line, actions (Visit website primary · Share · Suggest a correction). |
| Status signals | Two **separate** cards: "Owner claimed · since {date}" (or the unclaimed CTA card) and "Capabilities reviewed: {n} of {m} · {date}". Never merged. |
| Capability table | Columns: Capability · Group · Provision (mark + word) · Evidence (label + date). On phones it becomes stacked definition rows. Legend under the table. |
| Evidence label | Mono 12px uppercase text plus an info trigger that opens a tooltip (focusable, Esc closes) with COPY §6 wording. Built as a popover with the tooltip's look, so a tap opens it (D-042). |
| Missing data | "Not provided" in italic muted. Never a dash or empty cell. |
| Location block | `exact`: pin on a mini plate. `city`: the dashed approximate marker at the town's reference point, no pin and no area circle (ADR-0005 §4 and D-028 clarification 2 decide it; the earlier wording here said "approximate-area circle", corrected 2026-11-14, ticket 21). `hidden`: no map, text only. |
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
| Owner dashboard | Owned shops list (claim state, pending proposals), proposal diff view (before/after, "Pending review" badge), share kit, **Free artwork check by PREPTA** resource panel (D-050; earlier label "Provided by PREPTA") (configured state; the unconfigured state renders nothing). |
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
