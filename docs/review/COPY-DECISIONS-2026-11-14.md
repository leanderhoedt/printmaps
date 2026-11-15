# Copy decision table (2026-11-14)

**For the owner.** The rows of `docs/review/COPY-OWNER-APPROVAL-2026-11-10.md` still open after PR-9 (approved
2026-11-13, below), with the exact text today, a proposed revision and why. Nothing here is approved; the text stays as
it is until you answer **approve** (the proposal), **keep** (the text now) or **revise** (your words). Rows marked
*counsel* also wait for legal review (D-010). Claude changes no copy without your answer.

**PR-9 — approved by the owner (2026-11-13).** The claim form has no news or marketing consent; transactional mails stay
purpose-specific; no opt-in collects addresses for PREPTA.

## Overstatement checks (what a page must not overstate)

| Topic | Row | Text now | Proposal | Why |
|---|---|---|---|---|
| Media rights | F-2 (approved, D-025) | "The shop can add rights-cleared photos after claiming. We never use stock or invented shop photography." | "After claiming, a shop can send rights-cleared photos; an editor checks each before it appears. We never use stock or invented shop photography." | Owners can now send images (ticket 50), but profiles show none until ticket 54 (since landed, main `c656a37`: approved images now show); "add" reads as instant. |
| Verification | V-1 (approved; open) | "Only shops that do this work themselves. Outsourced and unconfirmed are hidden." | "Only shops reported to do this work themselves. Outsourced and not confirmed are hidden." | States reported provision as a fact (FR-006); "unconfirmed" differs from the label "Not confirmed". |
| Coverage | C-4 (approved; open) | "No shops in this view" | "No listed shops in this view" | Reads as "no print shops exist here". |
| Coverage | C-2 | "{n} shops listed with it" · "No published shop is listed with it yet." | "{n} listed shops report it" · "No listed shop reports it yet." | The count includes outsourced and not-confirmed provision and imported data: "report" says so. |
| Coverage | C-5 (approved wording) | "Starting in Belgium" · "A field guide to print shops, starting in Belgium." · "The atlas starts in Belgium." | Keep, once you approve D-004 (Belgium as the launch region). | The scope is a promise; D-004 is still "proposed". |
| Listing count | S-3 | "Print shops in {place}" · "{n} print shops listed in {place}" | Keep. | Computed from published listings; the page is indexable only with an approved intro and 3 or more shops. |
| Verification | V-5 | "{shop}, {place}. Reported in-house: {capabilities}. Reported outsourced: {capabilities}." | Keep. | "Reported" travels with the shared text, where the evidence labels cannot. |
| Verification | S-2 | "{shop}, a print shop in {place}: what it makes, who does the work and how we know." | "{shop}, a print shop in {place}, on Print Shop Atlas: what it reports it makes, and where each detail comes from." | "How we know" promises evidence on every profile; most capabilities are reported, not checked. |
| Coverage | S-4 | "{capability} print shops" · "{capability} print shops: {brand}" | Keep. | Titles only; the description and structured data use a definition only once approved (taxonomy table). |
| Coverage | S-5 | Page ledes as meta descriptions ("… starting in Belgium.", "Search a shop name, a city, a municipality or a Belgian postal code. …", …) | Keep, with D-004. | Accurate today; the Belgium scope rests on D-004. |
| PREPTA | S-6 | "Print Shop Atlas, a project by PREPTA: find print shops by place, process and craft. Starting in Belgium." · "A print shop's profile on Print Shop Atlas: its place, name and capabilities" | Keep, with D-004. | The approved credit; no PREPTA function is claimed. |

## Removal, erasure and privacy (counsel)

| Row | Text now | Proposal | Why |
|---|---|---|---|
| PR-2 | "Ask for a listing to be removed, or for your personal data in it to be changed or deleted. You don't need an account." (+ the two report ledes) | Keep for now; counsel to confirm. | Backed with limits: an erased detail leaves the atlas's pages, search, API, share images and stored history (D-052), but a profile cached on another server instance can show it for up to an hour (ADR-0007), backups keep it for their restore window (RETENTION.md), and copies outside the atlas are not reached. An approved removal is not restored by an ordinary action (D-068); since D-069 (main `e6ca1a89`) no nomination, import row ("a different business" included), editor listing, rename or owner change brings it back without an admin's documented review. The deletion right's wording is counsel's. |
| PR-4 (as changed 2026-11-13) | "…the listing of {shop} is no longer shown on Print Shop Atlas. Its record is kept. Their reason: {reason}" | Keep. | True: hidden and kept; since D-068 not restorable by an ordinary restore, and a republication needs a new documented review, so "never again" is not promised. Other ways back (a nomination, an import row marked "a different business", a rename) are gated by D-069 (done, migration 0042, main `e6ca1a89`). |
| PR-5 | "Required. We send the acknowledgement and the decision here, and use it for nothing else." · "An editor checks every report before anything changes. Your notes and email are never shown publicly." | Keep; counsel. | Purpose and use limits; retention in RETENTION.md. |
| PR-7 | "Your Print Shop Atlas account will be deleted after {date}" · "You have not signed in to Print Shop Atlas for nearly two years. …" | Keep; counsel. | The timeline (23 months, notice, 30 days) is RETENTION.md's. |
| PR-8 | "Shown on your profile once approved, with your permission. Use the shop's address, not your sign-in email." (+ phone hint, contact note) | Approve. | Low risk: matches D-042's permission and provenance. |
| PR-10 | "A shop or a person can ask to access, correct, restrict or remove information about them. Removal and privacy requests get priority, …" | "A shop or a person can ask for a copy of what the atlas holds about them, or for it to be corrected or removed. Removal and privacy requests get priority, …" Counsel. | There is no restriction flow; access is a staff export on request (ticket 59). |
| PR-1 | "An editor checks every request within a month, usually much sooner, …" | **Superseded 2026-11-15** (main `30beefc1`): no time is promised any more ("An editor checks every request, can hide the listing at once while deciding, and emails you the decision."); whether to state the legal limit is counsel's (COPY-REVIEW-2026-11-15 L-1). | A time promise; GDPR allows an extension (D-073). |
| P-6 | (missing) whether PREPTA can see what buyers search | Your wording, then counsel. A starting point: "The atlas's own analytics are daily counts of searches and clicks, never who searched. The host's request logs (kept {n} days) include page addresses, which can contain a search or an approximate location (rounded to about 1 km)." (`activity_counts` holds counts per day, event and dimension only, ticket 44; RETENTION.md on access logs; ticket 27). | A disclosure the privacy notice lacks. |
| L-1 to L-14 | privacy and terms drafts | Counsel first (D-010), then you. | Unchanged. |

## Launch gates (true only once an external setting exists)

| Row | Text now | Gate |
|---|---|---|
| F-5 | "We'll email you a one-time sign-in link. No password." and every "we email you" promise | A production mail provider (DP-29); until then production sends nothing and says "We couldn't send the email." |
| F-6 | "The contact address is added before the atlas opens to the public." · "…write to us from the contact page on Print Shop Atlas." | `CONTACT_EMAIL` and the production contact address (D-010); a production build fails without it. |

## Also open (added 2026-11-15 after review)

| Row | Text now | Proposal | Why |
|---|---|---|---|
| PR-3 | The removal decision's wording on hiding versus erasing | Counsel: whether hiding a listing meets an erasure request, and the backup window to state | A legal question, not a copy one. |
| F-3 | "None has been imported yet" (the import note) | Keep while true; it becomes false with the first production import | A factual claim that will expire. |
