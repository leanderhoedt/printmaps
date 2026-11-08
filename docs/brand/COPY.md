# Copy Deck — Print Shop Atlas

**Status:** Final for validation designs and implementation (ADR-0003, 2026-10-29). Strings ship from one message catalogue; this file is the source.
Changing the tone, attribution or positioning lines needs owner approval. Fixing typos or placeholders doesn't.
**Language:** English UI. Dates are written `12 Oct 2026` in UI and ISO in data. NL/FR appear only as **search aliases** (DP-24).

## 1. Voice
- Candid, knowledgeable, compact, design-literate, welcoming. Print makers are the protagonists. PREPTA is credited, not celebrated.
- Say what we know and how we know it. Show uncertainty plainly ("Not confirmed", "Not provided").
- Know process vs product vs finishing. Never call a finishing a process.
- Write **"we checked"** only when an editor checked evidence on a date.

## 2. Name and attribution
| Use | String |
|---|---|
| Product (working name) | **Print Shop Atlas** ("Printed Atlas" is the internal design-direction name and never appears in UI) |
| Short attribution (lockups, hero line, social, emails) | **A project by PREPTA** |
| Long attribution (footer, About, press) | **Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation.** *(Approved 2026-10-30, D-027)* |
| Methodology one-liner | Listings are free, sorted by relevance, distance and name, and never by payment or by whether a shop uses PREPTA. |

## 3. Landing (the 3-second test)
Within 3 seconds a visitor must know: **you can find print shops here, by place and by what they make, for free.**

| Slot | Copy |
|---|---|
| Eyebrow (mono) | `A FIELD GUIDE TO PRINT SHOPS — STARTING IN BELGIUM` |
| H1 | **Find the right print shop, not just the nearest one.** *(Approved 2026-10-30, D-027)* |
| Subhead | Search by city, process or finishing. See who prints in-house, and go straight to the shop. |
| Search label | Search a city, print shop or specialty |
| Search placeholder | Ghent, risograph, foil… *(AM-16 approved 2026-10-30)* |
| Primary button | Search the atlas |
| Map CTA (on the live map) | Explore the map |
| Quick chips label | Popular processes |
| Reassurance line | Free. No account. Links go straight to each shop. |
| Attribution line | A project by PREPTA · Listings are never ranked by commercial affiliation |
| Count (records exist, FR-003) | `{n} print shops mapped in {region} · last updated {date}` |
| Count (no records) | Building the atlas, one shop at a time. |
| Coverage honesty | We're starting in Belgium. Help us map what we're missing. **Add a shop** |
| Editorial line (secondary, not H1) | Great print starts with the right people. |

## 4. Navigation and footer
- Nav: **Explore** · **About** · **Add a shop** · **For shop owners** (sign in). **Stories** appears only when editorial content exists.
- Footer links: Methodology · Privacy · Terms · Corrections · Contact · Press *(Press: Claude's addition, 2026-10-31, ticket 46, so journalists find the kit; the owner may drop it)*.
- Footer note when no PREPTA URL is configured: "PREPTA" stays plain text (no link).
- With `NEXT_PUBLIC_PREPTA_URL` set to an https URL, "PREPTA" in the maker credit links there, opens in a new tab (a visible ↗, announced to screen readers) and carries only these static referral parameters (FR-033): `utm_source=print-shop-atlas`, `utm_medium=referral`, `utm_campaign=maker-credit`; any query in the configured URL is dropped. Never user, search or shop data. *(Claude's addition, ticket 04, D-036; the owner may change it.)*
- Interface strings ship from `messages/en.json`; this file stays the source (ticket 04).

## 5. Explore
| Slot | Copy |
|---|---|
| Filter groups | Process · Product · Finishing · Region · In-house only · Serves the trade (as reported) |
| AND/OR hint | Any selected **process** · **all** selected groups must match |
| In-house toggle help | Only shops that do this work themselves. Outsourced and unconfirmed are hidden. |
| Result count | `{n} shops match in this view` (`1 shop matches in this view`): it counts the shops in the visible map area (D-025 P1 #3). Plus `· demo data` in fixtures. Sheet title: **In this view** |
| Sort note | Sorted by relevance, then distance from {anchor} and name, never by payment. City-level shops use the average distance across their municipality. **How sorting works** ({anchor} names the real anchor: "Ghent centre" for a place search, "the centre of the map view" without one. On phones the note is behind the ⓘ button "How results are sorted" in the sheet header.) |
| City-level shops outside the zoom (ADR-0005 §5, confirmed 2026-10-30) | 1 more shop in {place} is listed at city level. Zoom out to include it. / {n} more shops in {place} are listed at city level. Zoom out to include them. [Zoom out] |
| Follow map | Update results when the map moves |
| Approximate distance (city-level listing, D-028) | ≈ {km} km · approximate (city-level location) |
| Locate button | Use my location (asks permission; nothing is stored) |
| Zero results | **No perfect match.** Try fewer filters, or suggest a printer we've missed. [Clear filters] [Add a shop] |
| Empty view (shops match, none in the visible map) | **No shops in this view** [Zoom out] [Show all {n}] |
| View switch | Group label "Show results as": **Map** · **List** |
| Sheet handle | "Resize results" (accessible name) |
| Tiles unavailable | **Map unavailable right now.** The list still works and shows every result. |
| Live map *(Claude's draft, 2026-11-07, ticket 11; the owner may change it)* | Region name "Map of these results" · Loading "Loading map…" · Ready "Map ready. {n} shops on the map." · Credit "Base map: Natural Earth (public domain)" · Marker name "{n}. {shop}, {place}" ({n} as the marker shows it, 01…) · Cluster name "{n} shops here: {names}" ("… and {more} more" past three) · Popover: name, place, the city-level line, **View profile** · **Website** · A result without a public position: "{n} result has no marker: its location isn't public." / "{n} results have no marker: their locations aren't public." · Zoom "Zoom in" / "Zoom out" · Gestures "Use Ctrl + scroll to zoom the map" / "Use ⌘ + scroll to zoom the map" / "Use two fingers to move the map" |
| Filters *(ticket 13, 2026-11-07; the groups, hint and in-house help are the approved rows above, the rest is Claude's draft)* | Form name **Filters** · Disclosures **Process** · **Product** · **Finishing** · **Region**, with "({n})" when values are chosen · Switch **In-house only** with its help · **Apply filters** · Applied list "Applied filters", each pill's remove control "Remove {value} filter", **Clear all** · Phones: **Filters** / **Filters ({n})**, sheet **Reset** and **Show {n} shops** (**Show 1 shop**, or **Show results** while the count is unknown) · Hint as one string "Any selected {process} · {all} selected groups must match" with **process** and **all** in bold (COPY §5 "AND/OR hint") |
| Sort and pages *(Claude's draft, 2026-11-07, ticket 15; the owner may change it)* | Sort select label **Sort**, options **Relevance** · **Distance** · **Name**; without a place the Distance option reads "Distance (search a place first)" and is disabled; the no-JavaScript button **Apply** · Sort notes: relevance keeps the note above; "Sorted by distance from {anchor}, then name, never by payment. City-level shops use the average distance across their municipality." · "Sorted by name, never by payment." · Past one page: "Showing {from}–{to} of {total}." · Page links (navigation "More results"): **Show the next {n}** · **Back to the start**. · While a new order loads: "Sorting…" · A page past the end of the list: "No more shops past this point: the list has changed since this link was made." with **Back to the start**. *Why not "Show more": the list renders on the server and works without JavaScript, so a page link replaces the list with the next page (numbered on: 51, 52…) instead of appending to it; the map shows the same page. COMPONENT-STATES §3 says "Show more"; appending in place can follow with the phone sheet (ticket 28) if the owner prefers it.* |
| Loading | Finding shops… (status message for screen readers) |
| Malformed link | Some filters in this link weren't recognised and were skipped. |
| Place-search scope *(Claude's draft, 2026-11-06, ticket 89, D-045; the owner may change it)* | Count: `{n} shops within {km} km of {place}` (`1 shop within {km} km of {place}`), plus `· demo data`; everywhere: `{n} shops listed` · Further away: `{n} more further away.` (`1 more further away.`) followed by the link to the next step that adds shops: **Include {n} more shops up to {km} km away** (**Include 1 more shop up to {km} km away**), or **Show all {n} shops** · Empty scope: **No shops within {km} km of {place} yet.** `{n} more further away.` [the same link] · Steps 15 → 30 → 60 km → everywhere; a step that adds no shop is skipped; the methodology explains them |
| Place and capability pages *(Claude's draft, 2026-11-07, tickets 40 and 41; the owner may change it)* | Place: eyebrow **Places** · H1 "Print shops in {place}" · count "{n} print shops in {place}" ("1 print shop in {place}") · "Draft intro, not yet approved" (demo mode only). Capability: eyebrow **Process** or **Finishing** · H1 "{capability} print shops" · count "{n} shops list it" ("1 shop lists it") · "Sorted by name, never by payment." · "Draft definition, not yet approved" (demo mode only) · empty: "No published shop lists it yet." with **Add a shop**. Both: **See them on the map** (the same search in Explore) · past 50 shops: "The first {shown} of {n}. Explore lists them all, a page at a time." · OG titles in §10. |
| List page without a map *(Claude's draft, 2026-10-31, ticket 08; the owner may change it)* | Eyebrow **Explore** · Heading **Find a print shop** · Lede: Search a city, municipality or Belgian postal code. Shops are listed by distance, then name, never by payment. · Label **City or postal code**, placeholder "Ghent, Gand or 9000", button **Search** · Count without a map: `{n} shops listed` (`1 shop listed`), plus `· demo data`; past one page: "Showing {from}–{to} of {total}." (ticket 15, below) · Demo cards add `· demo position` to the place line · A hidden listing: "The exact address isn't public." · 404 action: **Start from Explore** · Sort note without a place: "Sorted by name, never by payment. Search a city to sort by distance." · Unknown place: "We couldn't find “{place}”. Try a Belgian city, municipality or postal code." · Ambiguous: "“{place}” could mean more than one place. Did you mean {places}?" · Card actions: **View profile** · **Website** (with "of {shop}" for screen readers) |

## 5a. Add a shop (AM-17, approved 2026-10-30)
| Slot | Copy |
|---|---|
| Website field | Website (optional) |
| Identification field (required without a website) | How can an editor identify this shop? Street or area, what they print, how you know them. |
| Notice | Every nomination is checked by an editor before anything is published. Your notes and contact details are never shown publicly. |
| Duplicate hint | This might already be listed: {shop}. Is it the same business? *(only published listings are ever suggested)* |
| Form details *(Claude's draft, 2026-10-31, ticket 26; the owner may change them)* | Eyebrow: Add a shop · Heading: Suggest a print shop · Lede: Know a print shop that should be in the atlas? Tell us about it. · Fields: Shop name · City or postcode (For example Ghent, Gand or 9000.) · Website (optional) · How can an editor identify this shop? (hint: Street or area, what they print, how you know them. Needed when there is no website.) · Anything else? (optional) · Your email (optional) · ☐ Email me about this suggestion (Only about this suggestion. Leave it unticked to stay anonymous.) · [Send suggestion] · Duplicate actions: Open the listing · [It's a different shop. Send it] · Errors: summary "Please check the fields marked below.", one message per field · Rate limited: **Too many suggestions from here.** Nothing was sent. Try again in {n} minutes. · Failed: **We couldn't save your suggestion.** Nothing was sent. Please try again in a minute. · Received: **Thank you.** An editor will check your suggestion for {shop}. Nothing about it is published unless an editor approves it. [Suggest another shop] |

## 6. Evidence and provision labels (mirrors spec §6, the canonical table; provision tooltips are refined per value)
| Label | Tooltip |
|---|---|
| **In-house** | Production happens at this shop, as reported. |
| **Outsourced** | The shop arranges this through a partner. |
| **Not confirmed** | No source says who does this work. |
| **Editor checked · {date}** | An editor reviewed documented evidence for this capability on {date}. Not a quality guarantee. |
| **Owner reported · {date}** | The shop's representative reported this. Not independently checked. |
| **Imported from {source} · {date}** | Recorded by a data source. Not checked by us. |
| **Owner claimed · since {date}** | An editor approved this account's association with the business. Not a seal of quality or capability. |
| **Capabilities reviewed: {n} of {m} · {date}** | How many listed capabilities an editor has checked; {date} is the latest editor check. |
Never show a bare "Verified" or a check icon without one of these strings.

## 7. Shop profile
- Location precision: "Shown at city level. The exact address isn't public."
- Contact visibility: "Not public" (phone/email); "Website not listed".
- Missing data: **Not provided** (never inferred).
- Freshness: "Last checked {date} · last owner update {date}. Something wrong or out of date? **Suggest a correction**"
- Unclaimed CTA (spec §6): **Own this shop? Claim it.** Free, and reviewed by an editor.
- Claimed note: "This profile is managed by its owner. Owner edits and public corrections are reviewed before they change what you see here."
- Share: **Share this profile** · Copy link · Share… · Download share image (PNG). Help text: "Made only from public listing data. No logo unless the shop allows it."
  - Text-only card *(ticket 24, Claude's draft)*: label "What gets shared"; the shared title "{Shop}: {City} · Print Shop Atlas" (§10); the text "{Shop}, {City}. Reported in-house: {capabilities}. Reported outsourced: {capabilities}." (unconfirmed work and contact data never appear) and the canonical link; help "Made only from public listing data." (the logo sentence returns with the share image, ticket 45). Feedback: "Link copied." · "Couldn't copy the link. Select it below and copy it." The masthead's link to the panel says "Share".
- No photos: **No photos yet.** The shop can add rights-cleared photos after claiming. We never use stock or invented shop photography.

- Share images *(ticket 45; the approved D-025 share designs' words, with Claude's drafts marked)*: panel "Download share image (PNG)" with "Post · 1080 × 1350", "Story · 1080 × 1920", "Link preview · 1200 × 630" (screen readers hear "Download share image, …"); help "Made only from public listing data. No logo unless the shop allows it." · image: "Listed on Print Shop Atlas", "Print shop · {place}", "{place} · {postal code}" or "{place} · exact location not public" (*"{place} · not on the map"*), "Prints in-house" or "Capabilities listed" (*"No capabilities on record yet."*, *"{shown} of {n}"*), "Owner claimed · since {date}", "Capabilities reviewed: {n} of {m}", "Find us on / Print Shop Atlas", "Link in bio", "A project by PREPTA".
- Profile structure *(from the approved profile design, D-025; built in ticket 09)*: masthead "No. {nnn} · {place}" (plus "Demo fixture" on fixtures); **Visit website**; signal cards **Owner claimed** "since {date}" and **Capabilities reviewed: {n} of {m}** "latest editor check · {date}" (or "no editor check yet"); **Capability sheet** "What the shop offers, who does the work, and how we know." with columns Capability · Group · Provision · Evidence and the provision legend; **Products & clients** "Missing details are shown as missing, never guessed."; **Contact** with "Contact details appear only when the business allows public display. Links go straight to the shop."; **Sources & freshness** "Each evidence date on this profile, with its source." (a dated log: "{kind} {capabilities}.", "Claim approved: An editor approved the owner's claim.") with the freshness note; **Photos** with the no-photos text; label buttons "About the {label} label for {capability}".

## 8. Claim flow
| Step | Copy |
|---|---|
| Entry | **Claim {shop name}.** Claiming links your account to this business so you can keep its details accurate. It isn't a quality seal, and it doesn't verify capabilities. |
| Sign in | Enter your work email. We'll email you a one-time sign-in link. No password. |
| Link sent | **Check your inbox.** We sent a sign-in link to {email}. It expires in 60 minutes. Didn't get it? [Send again] |
| Send failed (truthful) | **We couldn't send the email.** Nothing was sent. Try again in a minute. |
| Sign-in page details *(Claude's draft, 2026-10-31, ticket 07; the owner may change them)* | Eyebrow: For shop owners · Heading: Sign in · Field: Work email · Button: Email me a sign-in link (Sending… while it sends) · Sent (approved claim.html step): Send again · Available again in {m:ss} · Use a different email · Didn't get it? Check spam, or wait a minute and send again. · Security check failed: **The security check didn't go through.** Nothing was sent. Please try again. · Rate limited: **Too many sign-in requests.** Nothing was sent. Try again in {n} minutes. · Confirm page: **Finish signing in** · Sign in to Print Shop Atlas as {email}. · [Sign in] · Didn't ask for this link? Close this page; nothing happens until you press Sign in. · Invalid address: Enter an email address, like name@example.com. · Bad or used link: This sign-in link has expired or was already used. Ask for a new one below. · Signed in: **You're signed in.** Signed in as {email}. [Sign out] |
| Evidence intro | Help an editor confirm you represent {shop name}. Pick what you can share. More signals mean a faster review. |
| Evidence options | Your role at the business · An email address at the shop's website domain (signal only) · A document (optional, private) · A phone callback to **the shop's public number on record** (never a number the claimant supplies) |
| Private upload note | Documents are private. Only editors see them, and we delete them 90 days after a decision. |
| Consent | ☐ Email me about this claim (required for updates). Separate and **unchecked**: ☐ Occasional news from Print Shop Atlas (optional) |
| Submitted | **Claim received.** An editor will review it. You'll get an email when there's a decision. Stepper: Requested → Evidence → Editor review → Decision |
| Competing claim | Another request for this business is under review. An editor will contact both parties. Nothing changes publicly until then. |
| Approved | **You manage {shop name}.** Your edits are reviewed before they go live. |
| Rejected | **Claim not approved.** Reason: {editor reason}. You can reply with more evidence. |
| Decision on the claimant's page *(ticket 39; the approved §8 and D-025 words)* | Eyebrow "Decision" · **You manage {shop}.** "Your edits are reviewed before they go live." · **Claim not approved.** with "Reason from the editor" and the reason · stepper: Editor review · {date}, Decision · "Approved · {date}" or "Not approved · {date}" (rejected in the error colour with ×, never a tick) · *Claude's draft:* after an override, **You no longer manage {shop}.** "An editor gave the listing to another account on {date}." *Not shown yet:* "You can reply with more evidence" and its button: there is no way to add evidence until 53 (the rejection mail still says it, COPY §11) |
| Built pages *(ticket 33; the approved D-025 claim design's words, with Claude's drafts marked)* | Profile card **Not claimed yet** · "Free · reviewed by an editor" · "Nobody manages this profile yet. If it’s your shop, claim it to keep the details accurate." · **Own this shop? Claim it.** · Entry: **Claim {shop}.**, the lede above, "What you can do after an editor approves" (three items), **Start claim**, **Back to the profile**, "Free. You never need PREPTA to claim, edit or be listed." · Side: "What claiming is not" (two items), "Your email and documents stay private. They never appear on the public profile." · Sign-in step (`/shops/{slug}/claim/sign-in`): "Step 1 of 3 · Sign in", **Enter your work email.**, "We’ll email you a one-time sign-in link. No password.", the field hint "An address at your shop’s own website domain helps the review, but it’s only one signal.", **Back**; the rest is the §8 sign-in copy · Evidence: "Step 2 of 3 · Evidence", **Show us you represent {shop}.**, **Your role** (Owner, Manager, Employee, Other), the options and consents above · *Claude's drafts:* "Signal only. Your sign-in email is at {domain}, the shop’s website." · "Signal only. Your sign-in email isn’t at {domain}, the shop’s website, so it isn’t available." · errors "Tick “Email me about this claim” so we can tell you the decision." · "Keep the notes to 600 characters." · "You have 5 claims waiting for review. Wait for a decision before you claim another shop." · "This shop can’t be claimed: it isn’t listed, or its owner already manages it." · "Your session has ended. Sign in again, then send the claim." · "We couldn’t send the confirmation email. Your claim is saved, and this page shows its progress." · Status: "Step 3 of 3 · Review", the stepper (Requested · date, Evidence · role, Editor review · In progress or Joint review, Decision · —), **Your claim is in review.** with the competing notice and "We don’t share who else asked." (the design's second sentence, about adding a note, waits for a way to add one, 53) |

## 9. PREPTA: transparent attribution and contextual discovery
**Wording rule:** never write "independent", "sponsored by", "powered by PREPTA", "partner", "verified by PREPTA" or "PREPTA customer". Independence shows through **behaviour**: neutral ranking, no PREPTA in search, map or profiles.

| Placement | Copy | Condition |
|---|---|---|
| Footer | Long attribution (§2) | Always |
| Landing | Attribution line (§3) | Always |
| About → "Who builds Print Shop Atlas" | PREPTA helps print shops check customer artwork against production requirements and prepare files for print. Print Shop Atlas is a free industry directory created by the team behind PREPTA. Listings and organic search rankings do not depend on PREPTA subscriptions or commercial relationships. *(Owner wording, 2026-10-31, checked against prepta.app the same day; "are independent of" became "do not depend on" under the §9 and §12 wording rule, D-038)* | Always |
| Owner dashboard: resource panel, labelled **Provided by PREPTA** | Preparing files for print? PREPTA's preflight checks can help. Optional, and never needed to claim, edit or publish your listing. [Open PREPTA ↗] | Only when `NEXT_PUBLIC_PREPTA_URL` + approved claims exist (FR-031) |
| Transactional email footer | Print Shop Atlas is a free print-industry resource by the team behind PREPTA. *(owner, 2026-10-31, D-037; informative, never promotional)* | Transactional emails only |
| Methodology page | "Who builds Print Shop Atlas" paragraph + how ranking stays independent of commercial affiliation (never "independent" as a claim) | Always |
| Privacy policy | Controller identity (PREPTA legal entity, pending D-010) + the short attribution | Always |
| Press page | Long attribution; creator credit "A project by PREPTA" | Always |
| Press page details *(Claude's draft, 2026-10-31, ticket 46; the owner may change them; source: `content/pages/press.md` and `messages/en.json` `press.*`)* | One-sentence description (the page lede, also for quoting): Print Shop Atlas is a free map and directory of print shops, searchable by place and by what each shop prints, starting in Belgium. · Sections: Who makes it (the long attribution and the D-038 paragraph) · Facts to get right (free, starting in Belgium and not complete, no shop count, the methodology one-liner, the evidence labels including imports, how shops get in) · How to credit (name in full; credit line "Print Shop Atlas, a project by PREPTA."; short credit; keep map credits; shop photos belong to the shop) · Using the logo (LOGO-SPEC §3, §5, §6) · Logo files: "The approved files, as they are. The large PNGs suit print and big screens; the SVGs scale to any size." · each card: title, use line, "Download {format}" | Always |
| Social / OG | "A project by PREPTA" (small, bottom) | Always |
| Educational sidebar (`docs/04` "clearly bounded educational sidebar") | A boxed "From PREPTA" note on editorial pages about preparing print files, linking to PREPTA's material | LATER with Stories, approved content only, and never on search, map or profiles |
| **Never** | Search results, map, markers, profiles' main content, ranking, nomination forms, any banner | — |

## 10. Social and preview templates
- **The Print Map:** `The Print Map — No. {nn}` / `Where do people print in {City}?` / `{n} shops mapped · {m} print {process} in-house` / footer: `Counts from Print Shop Atlas, {date} · A project by PREPTA`
- **Finishing Finder:** `Finishing Finder: {Finishing}` / one-line definition / "Shops that report it in-house" (with evidence labels).
- **Story / Reel cover:** `{City}: where people print` / CTA `Explore the map · link in bio`.
- **OG titles:**
  - home: `Print Shop Atlas: find print shops by place, process and craft`
  - city: `Print shops in {City}: Print Shop Atlas`
  - capability: `{Capability} print shops: Print Shop Atlas` *(Claude's draft, ticket 41)*
  - shop: `{Shop}: {City} · Print Shop Atlas`
  - Description: real fields only, no contact data.
- Demo watermark until real data: `ILLUSTRATIVE · DEMO DATA`.
- *Built (ticket 43, Claude's drafts where marked; the owner may change them):* Print Map "The Print Map — No. {nn}", "Where do people print in" / "{City}?", "{n} shops mapped" ("demo shops mapped"), *"{m} report {process} in-house"* (draft: "report", since the count includes unchecked capabilities), "Plate {nn} — {City}", "Dashed marker: a shop shown at city level, not its address"; story "{City}:" / "where people print" / "Explore the map · link in bio"; Finishing Finder "{Place} — No. {nn}" ("All places"), "Finishing Finder:", "Shops that report it", *"{shown} of {n}"*, *"Each label says where it comes from. Not a quality guarantee."*; *Shop spotlight "Shop spotlight — No. {nn}", the place, "From the published listing, {date}"*; foot "Counts from Print Shop Atlas, {date}" ("Counts from demo fixtures, {date}") with "A project by PREPTA" under the wordmark. Editor page (`/admin/social`) labels are in COPY §14's spirit and in `messages.admin.social`.

## 11. Transactional email (owner direction 2026-10-31, D-037; templates in `lib/mail/templates.ts`, plain text, the §9 footer on every mail, PREPTA only in that footer)
| Purpose | Subject | Body *(Claude's drafts except the owner's sign-in sentences)* |
|---|---|---|
| Sign-in | Your Print Shop Atlas sign-in link | You requested a sign-in link for Print Shop Atlas. {link} The link works once and expires in 60 minutes. If you didn't request this, you can safely ignore this email. *(first and last sentences: owner)* |
| Nomination received | We received your suggestion *(nothing the visitor typed, in the subject or the body: the address is not verified, D-040)* | Thank you for suggesting a print shop for Print Shop Atlas. An editor checks every suggestion, and nothing is published unless an editor approves it. We'll email you when there is a decision. You're receiving this because you asked to hear about your suggestion. |
| Claim received | We received your claim for {shop} | We received your request to manage the listing of {shop} on Print Shop Atlas. An editor will review it, and nothing changes publicly until then. Follow your claim: {link} |
| Claim approved | Your claim for {shop} was approved | An editor approved your request. You manage the listing of {shop} on Print Shop Atlas now, and your edits are reviewed before they go live. {link} |
| Claim not approved | About your claim for {shop} | An editor reviewed your request to manage the listing of {shop} and did not approve it. Reason: {reason} You can reply with more evidence: {link} |
| Ownership ended *(Claude's draft, ticket 39; to an owner an editor's override replaced; no reason, which stays with staff)* | About {shop} on Print Shop Atlas | An editor approved another account’s request to manage the listing of {shop}. You no longer manage it. {link} (the profile) |
| Correction received | We received your correction for {shop} | Thank you for your correction to the listing of {shop}. An editor reviews every change before it is published. |
| Nomination not added *(Claude's draft, ticket 32; the editor's reason only, never the internal note or anything the visitor typed, D-040)* | About your suggestion | An editor reviewed your suggestion for Print Shop Atlas and did not add it. Reason: {reason} You're receiving this because you asked to hear about your suggestion. |
| Profile live | Your print shop profile is live on Print Shop Atlas | The listing of {shop} is now published on Print Shop Atlas. {link} See something wrong? Every listing can be corrected from its page. |

Later transactional mail (for example the inactive-account notice, ticket 61) gets its own template with its ticket, following the same rules.

## 12. Never say
`#1 printer marketplace` · `every print shop` · `verified quality` · `instant quotes` · `powered by AI` · `independent` as a claim about Print Shop Atlas or its ownership ("not independently checked" in evidence tooltips is fine) · `trusted partner` · `best printers` · claims that a shop uses PREPTA · any number not computed from the database (or labelled demo data).

## 13. System pages
| Slot | Copy |
|---|---|
| 404 eyebrow | 404 · Page not available |
| 404 heading | This page isn’t available. |
| 404 lede | The link may be wrong, or the page may have moved. You can search the atlas or start from Explore. *(approved validation set, `validation/profile/gone.html`; the second sentence shows once /explore exists)* |
| Error eyebrow | Error *(the error and 503 strings below are Claude's draft, 2026-10-30; the owner may change them)* |
| Error heading | Something went wrong on our side. |
| Error lede | Nothing you did caused this. Please try again. |
| Error action | Try again |
| Temporarily unavailable (503, plain text) | Print Shop Atlas is temporarily unavailable. Please try again in a minute. |

## 14. Admin: listings and nominations *(Claude's draft, 2026-11-07, tickets 25 and 32; the owner may change it; staff-only pages)*
| Slot | Copy |
|---|---|
| Admin home entry | **Listings** · Publish, suppress and restore listings, and set how precisely each is shown. · "{n} suppressed · {drafts} waiting to be published" |
| Listings page | Heading **Listings** · Lede "Every change needs a reason. It takes effect on every public page at once and is logged with your account and the time." · Groups **Suppressed** ("No listing is suppressed."), **Drafts and pending** ("No listing is waiting to be published."), **Published** ("No listing is published.") · Entry link named "Manage {name}"; its line: place · status · Exact address, City level, Not on the map · "no map point" · "Last change, {date}: {reason}" |
| Listing page | Status badge (text plus shape): Draft, Pending, Published, Suppressed, Archived; suppressed reads "Suppressed · Hidden from public" · Back link **All listings** · "Shown at: {precision}" · **View the public profile** · Status section: **Publish** ("The listing appears on Explore, the map, the API and its profile at once."), **Suppress** ("The listing disappears from every public page at once. Its profile answers like a page that never existed."; confirm dialog "Suppress {name}?" — "It disappears from Explore, the map, the API and its profile at once, until someone restores it. Your reason goes in the audit log." — **Suppress listing** · **Cancel**), **Restore** ("The listing is public again at once, as it was.") · Field **Reason**, help "3 to 500 characters, kept in the audit log. Editors and admins see it here." · Map precision section: label **Show this listing at**, "Exact address (no map point recorded)", help "City level and not on the map keep the stored address point out of every public page.", button **Change precision** |
| After a change | "Published. The listing is public now." · "Suppressed. The listing is gone from every public page." · "Restored. The listing is public again." · "Precision changed." |
| Errors | "Someone changed this listing a moment ago. Check its status below and try again." · "That change isn't possible. Give a reason of 3 to 500 characters, and record a map point before showing an exact address." · "Your session can't make this change. Enter a code at two-step verification and try again." |
| Nominations *(ticket 32)* | Admin home entry **Nominations** · Review suggested shops: approve one as a private draft listing, or reject it with a reason. · "{n} waiting" · Page **Nominations** · Lede "Approve a suggestion into a private draft listing, or reject it. Every decision needs a reason and is logged with your account and the time." · Groups **Waiting** ("No nomination is waiting."), **Decided recently** ("No decision yet.") · Badges Waiting, Approved, Rejected · Entry "Suggested on {date} for {place}" · Fields **Website**, **How to identify it**, **Context** ("Not given") · "The submitter asked to hear about the decision." / "The submitter did not ask to hear back." · Signals "Same name in the same place, or the same website, as an earlier nomination." (**Open the earlier nomination**) · "The form pointed to the listing {shop}; the submitter said this is a different shop." (**Open {shop}**) · **Decision**: "Approving creates a city-level draft listing from the name, place and website. Nothing is public until someone publishes it." · **Reason** ("3 to 500 characters, kept in the audit log. When you reject, a submitter who asked to hear back receives this reason by email.") · **Internal note (optional)** ("Up to 2,000 characters, for editors and admins only. It is never emailed or shown publicly.") · **Approve as draft** · **Reject** · Decided: "{status} on {date}: {reason}" · "Internal note: {note}" · **Open its listing** · After: "Nomination approved. This draft listing stays private until you publish it." · "Rejected. The submitter was emailed the reason." · "Rejected. The submitter did not ask to hear back." · "Rejected. The email with the reason could not be sent." · After publishing a nominated draft: "The submitter who asked to hear back was emailed that the profile is live." / "The email telling the submitter that the profile is live could not be sent." · Errors: "Someone decided this nomination a moment ago. Its decision is below." · "Give a reason of 3 to 500 characters and a note of at most 2,000." · "Your session can't make this decision. Enter a code at two-step verification and try again." |
| Claims *(ticket 39)* | Admin home entry **Claims** · Decide who manages a listing: approve a claim as its owner, or reject it with a reason. · "{n} waiting" · Page **Claims** · Lede "Approving makes the claimant the listing’s one owner and shows “Owner claimed” on its profile. Signals help, but only your decision approves. Every decision needs a reason and is logged with your account and the time." · Groups **Waiting** ("No claim is waiting."), **Decided recently** ("No decision yet.") · "Requested on {date} by {claimant}" · "Role at the business: {role}" · **Signals** "None of these approves a claim on its own." ("The claimant’s verified address is at the shop’s website domain." / "…is not at…", "Asked for a callback to the public number on record: {phone}.", "Offered something else; see the notes.") · **Notes from the claimant** ("No notes.") · **Current owner** ("Managed by {owners}." / "Nobody manages this listing yet."), **Claims on this listing**, "{n} other claims on this listing are waiting." · **Decision**: "Approving makes the claimant the listing’s owner at once. The claimant gets an email with the decision; a rejection includes your reason." · **Reason** ("3 to 500 characters, kept in the audit log. The claimant receives it by email.") · **Internal note (optional)** ("…never emailed or shown to the claimant.") · **Override reason** ("{owners} manages this listing now. Approving this claim ends that ownership: say why (3 to 500 characters).") · **Approve as owner** · **Reject** · After: "Approved. The claimant manages the listing now and was emailed." (or "…the email could not be sent.") · "Rejected. The claimant was emailed the reason." (or "…could not be sent.") · Errors: "This listing already has an owner. Give an override reason to replace them, or reject the claim." · "Someone decided this claim a moment ago. Its decision is below." · "Give a reason of 3 to 500 characters, a note of at most 2,000, and an override reason only when approving." |
| Activity and social images *(tickets 43 and 44)* | Admin home entries **Activity** ("What people do on the atlas, counted by day: searches, filters, profile opens, website clicks and more.") and **Social images** ("Make Instagram posts and stories, and link cards, from live listing data, and download them.") · Activity page: lede "Counts by day (UTC). No cookies and nothing about any visitor: each number below is all that is stored.", **Last 7 days** with "7 days before: {n}", events Searches, Filters applied, Profile opens, Website clicks, Nominations, Claims approved, Share images, PREPTA resource opens, **From a search to a shop** ("Profiles opened from Explore, plus website clicks on result cards: the north-star proxy (spec §1).") and **By day, last 14 days** · Social page: the template, size, city, process, finishing, shop, issue number and headline fields with their help, the spotlight rule and **The shop agreed to be spotlighted**, **Make the image**, **Preview**, **Download PNG**, and the errors in `messages.admin.social.errors` |

