# Copy review: COPY §5, §11 and §14 (2026-11-09)

The owner asked (2026-11-09) for COPY §5 (Explore), §11 (transactional email) and §14 (admin) to be reviewed for
accuracy, unsubstantiated claims, privacy statements, PREPTA neutrality and voice. They stay provisional: every change
below is **Claude's draft**, not owner-approved copy, and no legal text counts as approved for publication (D-010).
Reviewed against the code by a review subagent for Claude; the findings are checked against `messages/en/*.json`,
`lib/mail/templates.ts` and the migrations they describe.

**PREPTA neutrality:** no finding. PREPTA appears only in the mail footer (D-037); the sort notes say "never by payment"
without naming it (§9).

## Findings and what happened to them

| # | Where | Problem | Draft | Status |
|---|---|---|---|---|
| A1 | §11 `profileLive` | The subject "Your print shop profile is live on Print Shop Atlas" goes to the person who suggested the shop, not to the shop; no "why you get this" line | Subject "A shop you suggested is now on Print Shop Atlas"; body "{shop}, which you suggested, is now listed on Print Shop Atlas. {link} See something wrong? Every listing can be corrected from its page. You're receiving this because you asked to hear about your suggestion." | Applied as a draft (lane `copy-accuracy`) |
| A2 | §11 `claimNotApproved`, `ownershipEndedByEditor`, `removalDeclined` | "reply with more evidence", "reply to this email": no Reply-To is set and the mail provider is undecided (DP-29); evidence by email would escape the 90-day purge; the claim link is a read-only status page | Claim: "If the listing is still open to claims, you can claim it from its page once more, with other evidence: {link} If you think the decision is wrong, write to us from the contact page on Print Shop Atlas." (a claimed listing takes no new claim). Disputes: "If you think this is wrong, write to us from the contact page on Print Shop Atlas." | Applied as a draft (`copy-accuracy`) |
| A3 | §5 place pages "{n} print shops in {place}" | A coverage claim on an indexed page | "{n} print shops listed in {place}" | Applied as a draft (`copy-accuracy`) |
| A4 | privacy notice "no map provider receives your address" | False since ticket 22's street tiles | The map section names the tile host and what it receives | Done (lane `d057-tiles`, draft for legal review) |
| A5 | §11 `nominationReceived` "We'll email you when there is a decision" | An approval mails nothing until the listing is published | "We'll email you if an editor decides not to add it, or once it is listed." | Applied as a draft (`copy-accuracy`) |
| A6 | §11 `correctionReceived` "your correction" | Also sent for problem reports | Subject "We received your report about {shop}"; body "Thank you for your report on the listing of {shop}. An editor reads every report, and nothing on the listing changes unless an editor approves it." | Applied as a draft (`copy-accuracy`) |
| A7 | §11 `removalReceived` "within a month at the latest" | The due date is a target; the pages say "usually much sooner" | "…within a month, usually much sooner, and email you the decision." | Applied as a draft (`copy-accuracy`) |
| A8 | §11 `inactiveAccount` "we will delete yours on {date}… you need do nothing" | Deletion runs on the next job after the date (later if a request is open); archaic wording | "…your account will be deleted after {date}… sign in before {date}… If you no longer need it, there is nothing to do." | Applied as a draft (`copy-accuracy`) |
| A9 | §11 `removalApproved` "no longer shown" | Wrong for one-detail requests | Separate mails for one detail | Done (ticket 92) |
| A10 | §5 `inHouseHelp` "Only shops that do this work themselves. Outsourced and unconfirmed are hidden." | States reported provision as fact (FR-006); "unconfirmed" differs from the label "Not confirmed" | "Only shops reported to do this work themselves. Outsourced and not confirmed are hidden." | **Owner decision:** an approved row; not changed |
| A11 | §5 `emptyView` "No shops in this view" | Reads as "no print shops exist here" | "No listed shops in this view" | **Owner decision:** approved copy (D-025, P1 round); not changed |
| A12 | capability pages "{n} shops list it" | Includes outsourced and not-confirmed provision; data can be imported | "{n} shops listed with it" ("1 shop listed with it"; "No published shop is listed with it yet."): what the listings record, without saying who does the work or how it is known (the cards say that) | Applied as a draft (`copy-accuracy`) |
| A13 | `map.ready` "Map ready. {n} shops on the map." | No singular ("1 shops") | "Map ready. 1 shop on the map." | Applied (ticket 91, which changed the count) |
| A14 | §14 `admin.reports.appliesContact` "…is removed, so it never appears without permission" | False: approval waits (`needs_both`), nothing is removed | "Approving shows it on the profile, with the owner's permission. If the listing holds another contact detail the owner did not give, approval waits until the owner sends both." | Applied as a draft (`copy-accuracy`) |
| A15 | §14 `removalApplies` "Approving removes the listing" | Approval hides it; the record stays | "Approving keeps the listing hidden from every public page (it stays hidden, or is hidden now); its record stays stored. Rejecting keeps it public (and restores it if it was hidden)…" | Applied as a draft (`copy-accuracy`) |
| A16 | privacy notice "an email 30 days after the last message about it" | An approved suggestion never published keeps the address 180 days | Add "or 180 days after an editor approves a suggestion that is never published" | Applied as a draft (`copy-accuracy`) |
| A17 | `admin.privacy` "Export everything the atlas keeps…" | Overclaims (staff notes and logs excluded) | "Export the personal data the atlas database keeps for one email address." | Done (ticket 59) |

Notes only (no change needed): sign-in "60 minutes", the municipality distance note, the view-centre anchor, the
Activity lede and "Your edits are reviewed before they go live" match the code. COPY itself drifts from the shipped
strings in a few places (§2's email attribution, §5's "Serves the trade" and "Use my location", which do not ship yet,
§5's missing "© OpenStreetMap" credit, the §14 reports lede); COPY follows the code there when its sections are next
edited.
