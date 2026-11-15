# Copy review (2026-11-15): this wave's new strings and the promises the owner listed

**For the owner (and counsel for the legal rows).** All strings below are Claude's drafts and stay provisional. Checked
against what the code does on main and in the open lanes. "Applied" rows were demonstrably unsupported and are changed
in the code now; the others wait for you.

## Applied (an unsupported promise removed)

| Where | Before | After | Why |
|---|---|---|---|
| Removal request received (page and email, ticket 47) | "An editor will check it within a month, usually much sooner, and email you the decision." | "An editor will check it and email you the decision." | No completion time is promised (D-073: "never promised completion times or legal deadlines"). "Usually much sooner" was a promise nothing measures; "within a month" would promise the GDPR Art. 12(3) limit to every request, and leaves out that the law allows an extension. The deadline is tracked by the team (FRESHNESS.md); whether and how to state it is counsel's (L-1). |
| The removal page's "when" | "An editor checks every request within a month, usually much sooner, and can hide the listing at once while deciding." | "An editor checks every request, can hide the listing at once while deciding, and emails you the decision." | As above. "At once" is accurate: an editor's hide is immediate (ticket 47). |

The superseded intermediate wording ("…within a month of receiving it") never landed. PR-1 in COPY-OWNER-APPROVAL-2026-11-10.md quotes the older wording; this table supersedes it.

## For your approval (exact wording)

| # | Where | Current | Proposed | Why |
|---|---|---|---|---|
| C-1 | Locate button hint (COPY §5, approved wording) | "Use my location (asks permission; nothing is stored)" | "Use my location (asks permission; your exact position is never sent or stored)" | The rounded view (2 decimals, about 1 km) goes into the link, so hosting access logs hold it; the exact position never leaves the browser. |
| C-2 | Near-me label (ticket 27, new) | — | "Near you: a view about {km} km across, around your approximate position (rounded to about 1 km). Widen the search" | Says the scope plainly; the widen link doubles the view. |
| C-3 | Location refused or unavailable (ticket 27) | — | "Your location isn’t available. Type a city or postal code instead." | Accurate for a refusal, no position, or a browser without location. |
| C-4 | Compact search bar label (COMPONENT-STATES §2) | — | "Search" (visible), the full label kept for screen readers | Specified by §2; nothing to approve beyond the word. |
| C-5 | Media credit (ticket 54) | — | The credit line as given, or "© {rights holder}"; upload hint: "Left empty, the profile credits the rights holder, as “© Jane Doe”." | The uploader is told before sending that the holder's name is shown. |
| C-6 | Takedown help (admin, ticket 54) | "…a copy of the page cached elsewhere can keep its caption for up to an hour…" | "…It is deleted with its files at once, and the atlas stops showing and serving it on every page. Copies people saved, or that other sites keep, are beyond the atlas’s control…" | True since media are `private, no-store` and profiles read them on every request (D-070). |
| C-7 | Atlas report (admin, ticket 58) | — | Lede "Counts from what the atlas records, as of {at}. No visitor or engagement figures appear here: the atlas measures none beyond the activity counts." and the section labels | Accurate: every figure is a count from the database. |
| C-8 | Privacy review (admin, D-069) | — | "This listing may re-create a business that was removed at someone’s request for privacy reasons. An admin reviews it before it is published, renamed or has its website changed." and the admin's lede and errors (`messages.admin.listings.privacyReview`) | Staff only; says what the gate does and nothing about the removed listing to editors. |

## Checked, no change needed

- **Third-party caches:** no page promises deletion from other sites' caches; the takedown help now says so (C-6).
- **Backups:** the privacy page promises scheduled deletion from the atlas's records only and says nothing about backups;
  counsel should add the backup retention statement (L-row) once the hosting plan is chosen (ticket 66).
- **Verified capabilities:** the methodology page says "We never show a bare 'verified' mark"; profiles show evidence
  labels only.
- **Coverage:** "We're starting in Belgium. Help us map what we're missing." makes no completeness claim.
- **PREPTA:** the maker credit and press page describe PREPTA as the maker only. The one PREPTA feature named is the
  owner dashboard's "Free artwork check by PREPTA" panel, approved by the owner (D-050, COPY §9).

## Legal (counsel)

| # | Item |
|---|---|
| L-1 | Whether the removal and privacy pages and the receipt mail should state the GDPR Art. 12(3) response limit (one month, extendable by two with notice), and in what words. Until counsel decides, no time is stated. |
| L-2 | The privacy page's statement on backups and their retention, once hosting is chosen. |
