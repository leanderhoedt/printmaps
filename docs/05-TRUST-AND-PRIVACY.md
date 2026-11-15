# TRUST, DATA GOVERNANCE, ACCESSIBILITY & PRIVACY

**This is product/engineering guidance, not legal advice.** Professional review is needed before production publication in relevant jurisdictions.

## Neutrality / editorial independence from sales incentives
- Anyone can be discovered without PREPTA software, a subscription, reciprocal linking or paying a fee.
- No PREPTA customer prioritization in default ordering, filters, evidence status or editorial spotlight selection.
- `Owner claimed` and `editor checked capability` mean different things; never combine them into a misleading trust score.
- No paid placement in MVP. If introduced later, sponsorship must be separate, distinctly labeled and formally specified before development.
- Publish a method page detailing sorting, source coverage, corrections and limitations.

## Listing source & OSM requirements
- Production import batches require source ID, URL/license, acquisition method, date, attribution and allowed use assessment.
- OpenStreetMap labels may identify candidate businesses, but quality is uneven; `shop=copyshop` and `craft=printer` are not synonymous; verify business category.
- If OSM data is used, comply with its ODbL attribution and share-alike implications where applicable, including derived databases and public exports. Legal review and separate provenance are prerequisites to mass imports.
- No automated scraping from services where prohibited. A shop's public webpage isn't unconditional permission to copy images, descriptions or personal contact details.
- No generic field `verified=true`; maintain fact-specific evidence records and timestamps. If evidence is withdrawn, downgrade labels and review publication.

## Data subject and business rights
- Treat sole proprietor names, public addresses, emails and profiles as potentially personal data. Publish only necessary, justified fields; privacy-first workflows for requests to access, correct, restrict or remove.
- Provide easy, effective `suggest correction`, `report`, and direct deletion/suppression request channels. Record review outcome while minimizing audit retention.
- **One personal detail (D-052, owner 2026-11-09):** a request may remove or redact a single personal detail (personal email or phone, a named contact person, other personal data shown publicly) without removing the listing. An approved removal is applied to the atlas's records at once; public surfaces follow at once, except a profile page cached on another server instance, which follows within its cache lifetime (up to an hour); access-controlled images are never cached (D-070); backups keep a copy for their restore window; copies saved elsewhere are beyond the atlas's control. It scrubs earlier stored copies, and blocks the same value from returning through owner edits, corrections or imports; the audit trail keeps the kind of detail, actor and time, never the value; business data is not removed because a personal detail is. Ticket 92. *Privacy-notice wording: legal review (D-010).* **Other personal data (D-059):** a manual review names the values and/or chooses "town only"; named values are blocked per listing in every field and ingestion path (owner edits, corrections, CSV import, media captions) and scrubbed from the listing's stored text, requests and history; business words (name, website, place, specialties) are never blocked this way. Claims and suggestions about the listing are scrubbed too. Backups held by the database provider keep earlier copies until its restore window passes; a restore goes into a new branch and follows `docs/operations/RETENTION.md` before it serves the site. **Approved removals (D-068, owner 2026-11-13):** an approved removal or privacy request for the whole listing keeps it hidden: an editor's ordinary restore is refused, and republication needs an admin's documented review that it is permissible (its reason recorded); erased details never return; ordinary suppression and business closure stay separate. This is no ban on a later lawful listing of the business: the lock concerns the approved decision and the erased data.
- Do not automatically display private residence if business contact address is residential and not appropriate for disclosure; allow service-area-only or city-level positioning after editorial review.
- Do not display contact emails entered in a claim form on public pages by default. Separate authenticated owner email from intentionally public business email.
- Implement explicit retention policy for pending claims, rejected submissions, rate-limit fingerprints, audit logs, media and inactive accounts; define purge job and associated tests.
- EU GDPR: identify controller, legal basis, processor agreements, international transfers, cookie and tracking consent, privacy notice and exercise of data subject rights **before public release**.

## Abuse threat model

| Attack | Main defense | Test |
|---|---|---|
| Fake shop or spam listing | Pending moderation + rate limit + duplicate heuristic | Cannot publish directly |
| Shop ownership hijack | Multi-signal evidence + editor approval + conflict workflow | Competing claim review |
| Malicious markdown/html | Escape output, no unsanitized HTML injection | XSS payload shows as text |
| SSRF via website URL | No arbitrary fetch or strict egress validation | Internal IP rejected |
| Unauthorized owner edits | Session verification + RLS + server role authorization | API call denied |
| Private evidence leakage | Separate private storage + signed URLs | Guest cannot access |
| DoS via map viewport | Rate limit, bbox/max-result clamps, indexes | Query caps enforced |
| Copyright claim | Rights evidence + takedown workflow | Asset removed and cache invalidated |
| Stale listing misinformation | Freshness labels, owner reconfirmation, correction | Stale warnings where needed |
| Accidental PREPTA sales list | Purpose separation and retention policy | No export path of owner contact data |

## Minimum security controls
- HTTPS production, secure cookies, CSRF protection as appropriate, protection against open redirects, no service secrets on client, strict input validation.
- Auth and all mutations have replay-safe server-side controls; ownership checks never rely only on a hidden form field.
- File upload: content sniff, allowed formats, max size/dimensions, AV checks if available, EXIF stripping, moderation before public exposure, rate limits.
- Moderation audit events capture who, what and when with sensitive details redacted, separate from publicly visible explanations.
- Backups, restore drill and access revocation documented. No hard-coded super-admin account.
- Bot defense must not impair accessibility; use honeypot / quotas, progressive CAPTCHA only as necessary.

## Accessibility contract
- Target WCAG 2.2 AA; map is an enhancement, list is an equivalent usable discovery path.
- Full keyboard path: search → filters → list cards → shop profile → website/contact; no map interaction required.
- Semantic headings, status changes announced in live regions, dialogs with focus trapping/return, labels and error text linked to input.
- Color contrast and focus state; selected markers visible without relying only on color; touch targets comfortably sized.
- Do not force animation; honor `prefers-reduced-motion`; no large parallax scroll effects.
- Screenreader names for each relevant action; map markers with accessible shop names and location descriptions.
- Automated axe tests plus manual keyboard and VoiceOver/TalkBack or comparable assistive testing.

## Consent / third parties
- No third-party advertising pixel in MVP. Avoid installing optional marketing analytics before proper consent/assessment.
- Map tiles/geocoding may transmit IP and map usage to providers; disclose and choose provider with suitable privacy terms.
- Geolocation is opt-in on user action; do not log precise coordinates or share with marketing system.
- PREPTA links are ordinary labeled outbound links; any optional UTM referral params must be documented and avoid user/shop PII.

## Moderation and trust UI
- Every public profile includes a non-alarming data freshness note and correction affordance.
- `This listing was imported from [source]` is visibly different from `Owner reported · [date]` (labels per spec §6 v1.1).
- Editorial verification label only after actual evidence check with timestamp and audit record.
- Public explainers answer: how shops are included, whether listings are free, how sorting works, who built PSA, and whether PREPTA can see buyers' searches.

## Go-live signoffs
1. Rights/licensing for starter dataset and image library.
2. GDPR controller identity/notice/retention and data processing arrangements.
3. Admin access, backups, audit events, abuse testing and private-media exposure check.
4. Authentication, claim workflows and duplicate resolution sanity checks.
5. PREPTA relationship visible in press, About, site chrome and owner tools.
6. Accessibility review of desktop and mobile primary paths.
