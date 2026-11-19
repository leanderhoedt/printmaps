# Screen-reader checks: VoiceOver and TalkBack (prepared 2026-11-18, not performed)

Prepared by Claude for tickets 65 and 67 (owner 2026-11-18: "Prepare but do not falsely mark physical-device
VoiceOver/TalkBack checks as passed"). **No row below has been performed.** A person runs them on real devices, fills
in the result, and files a ticket for each failure (ticket 67). Automated coverage that already passes: axe on every
public route at every width and theme, keyboard order and focus rings (`tests/e2e/audit.spec.ts`), accessible names
of markers, sheets and dialogs (the component specs).

Devices: iPhone with the current iOS and Safari (VoiceOver); Android phone with the current Chrome (TalkBack); a Mac
with Safari (VoiceOver), optional. Record the device, OS, browser and screen-reader versions in each row.

| # | Where | Steps | Expected | Device / versions | Result |
|---|---|---|---|---|---|
| SR-1 | `/` | Swipe through the page from the top | "Skip to main content", the home link, the navigation, the H1, the search field with its label, the demo notice; the map is announced as a map region with its name; the maker credit is read in the footer | | not performed |
| SR-2 | `/explore?place=ghent` | Search "Ghent" by voice or keyboard; open the suggestions | The combobox announces its expanded state and the number of suggestions; choosing one loads the results and the count is announced (live region) | | not performed |
| SR-3 | Explore, phone | Use the results sheet: the "Resize results" handle | The handle is a button with its state (peek, half, full); double-tap cycles; the list is reachable after it | | not performed |
| SR-4 | Explore | Open Filters; change a group; Apply | The sheet is a dialog with its title; focus moves into it and back to Filters on close; the new count is announced | | not performed |
| SR-5 | Explore, map | Move to a marker and activate it | The marker's name says the shop and its place ("approximate" for a city-level one); the popover opens with the shop's name; closing returns to the marker | | not performed |
| SR-6 | Explore | Switch Map / List | The switch announces the selected view | | not performed |
| SR-7 | A profile (`/shops/demo-print-house-01`) | Read the page | Name, place, each capability with its provision and evidence label; the website link says it opens a new tab; the mini map's description; the report link | | not performed |
| SR-8 | `/add-shop` | Submit with a required field empty | The error is announced and focus moves to the first invalid field, which says why | | not performed |
| SR-9 | `/login` | Request a link | The result ("Check your inbox" or the error) is announced | | not performed |
| SR-10 | Any page, phone landscape | Rotate to landscape on Explore | The side panel and the map are reachable; nothing is announced twice or hidden | | not performed |
| SR-11 | Dark mode | Repeat SR-1 and SR-7 with the system in dark mode | Same announcements | | not performed |
| SR-12 | Reduced motion | With "Reduce motion" on, open the sheet and a dialog | Nothing animates; focus order unchanged | | not performed |

Limitations to record: anything a screen reader reads that the visual page does not show, or the reverse; gestures that
do not work with the screen reader on.
