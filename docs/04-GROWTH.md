# GROWTH, DISTRIBUTION & CONTENT: Print Shop Atlas

**Objective:** Product-led distribution for a public utility. Awareness for PREPTA is a secondary outcome of useful, transparent work, not the purpose of every interaction.

## Brand disclosure and commercial boundaries
- Use the approved footer `Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are never ranked by commercial affiliation.` (D-027; short: `A project by PREPTA`, ADR-0003) in footer, About, press and wherever project origin matters. On Reddit and launch posts, say outright that PREPTA made the project.
- Do not claim affiliation with any listed shop or sponsor just because it appears in the directory. A claim badge means account/business association was approved, not that PSA or PREPTA endorses the shop.
- Avoid tracking identifiable shop visitors to sell PREPTA; never export public listing email addresses to a sales CRM without a separate lawful basis and appropriate consent/notice.
- PREPTA resource: optional in shop-owner tools, or in a clearly bounded educational sidebar; no forced PREPTA CTA in search, no PREPTA banners beside every map marker, no pay-for-rank.

## Marketing flywheel
1. Publish genuinely valuable region data with actual listed shops.
2. A shop discovers/claims its profile and enriches capabilities.
3. Owner can generate a beautiful, branded `Find us on Print Shop Atlas` post or story.
4. Their customers and adjacent shops click and discover the atlas.
5. More shops nominate themselves and correct data; coverage improves.
6. An editor shares niche insights / spotlights, tagging shops only with permission.
7. Relevant operators see subtle PREPTA maker credit, and some may explore the optional PREPTA tool.

Measure conversion at each stage before investing in new marketing mechanics. A map that gets shares but contains stale or misleading shops is not a win.

## Location launch plan
- **Pilot:** Belgium; pick one dense region/city cluster where manual verification is feasible. Publish area-specific counts only when queries return those actual shops.
- **Expansion:** Belgium-wide then Netherlands/Luxembourg based on quality/market signal, not arbitrary content-scale milestones.
- **Seeding:** manually source 100–200 candidate shops as a planning aspiration. Only rights-cleared, moderated, checked records become public.
- **Brand identity:** geographic naming should not overpromise (`Belgium's entire print scene`) if coverage is partial; early hero can say `We're starting in Belgium. Help us map what we're missing.`

## Instagram formats & generator requirements
- **4:5 carousel cover (1080×1350):** bold numbered city/subject headline, one strong true data point if available, graphic inset of licensed photo or stylized map illustration, subtle maker lockup.
- **Carousel detail slides:** print processes, correct citations, profile snippets, meaningful explanation, end card `Discover the map / nominate a shop`. No unsupported claim that a highlighted shop operates certain equipment.
- **Story (1080×1920):** generous top/bottom safe areas for Instagram UI; simple location/name, clear atlas link CTA, and maker credit.
- **OG (1200×630):** home, city and shop pages; minimal text; generated server-side; source metadata validation and alt text.
- **Shop share asset:** shop logo/photo used only if approved; otherwise branded typography. Generated text includes city and confirmed capabilities, with `Owner reported` label if useful; no giant PREPTA sponsor mark.
- Exports must be real PNG/JPEG files that editors and claimed owners can download, not screenshots of the UI.
- **Editorial safeguards:** no synthetic faces impersonating staff; don't fabricate screenshots of a shop's work; don't use copyright-infringing assets.

## Content series / reusable editorial templates
1. **The Print Map:** `Where do people print in [City]?` Data-backed directory highlights; counts computed from DB.
2. **Behind the Press:** an opt-in shop interview, 3 verified production facts, process photography, linking to profile.
3. **The Finishing Finder:** one specialty, what it means, examples, nearby shops that self-report or are confirmed to provide it.
4. **Independent Print Shop Spotlight:** studio story, production specialty, website; never pay-to-play.
5. **The Missing Pins:** openly ask communities for omissions, correction requests and false positives.

## Reddit launch policy
- Be transparent about creator/PREPTA affiliation wherever shared. Any paid or financially interested promotion should follow subreddit moderation rules.
- Check each community's current self-promotion rules just before posting. Some professional printing communities prohibit affiliated tools and site launches, including free resources. **Do not plan to evade subreddit restrictions by concealing PREPTA.**
- Prioritize real helpful map findings and requests for local corrections in communities allowing self-made projects. Do not blast identical posts to dozens of subs.
- If a subreddit prohibits website sharing, engage usefully without a link or do not post. Seek mod approval for appropriate contexts when uncertain.
- Follow up on substantive comments, fix data, publish a changelog; don't use fake testimonials, sockpuppets or engagement manipulation.

### Reddit post (replace all brackets with true data; inspect rules first)

**Title:** I mapped [verified number] print shops around [city/region]. What did I miss?

**Body:**

> I made a free interactive map to help people find local print shops by location and specialty, digital, offset, wide format, packaging and more. It links directly to the shops; no account or quote broker needed. We're starting in [actual area], and some capabilities still need confirmation. Full disclosure: I'm working on PREPTA, a prepress software product, and our team built this free industry resource. Listings aren't ranked by whether anyone uses PREPTA. If you're local, which printers should we add or correct? [link, only if allowed by subreddit rules]

Never use this without verifying actual launch data and applicable rules.

### Instagram launch caption (replace placeholders)

> Great print starts with the right people. 🗺️ We're building a free atlas of print shops in [area]-from offset and digital to specialty finishing. Explore shops by location, process and craft. Is your favorite local printer missing? Tell us. A project by PREPTA. [link in bio]

### Owner onboarding / share email

**Subject:** Your print shop profile is live on Print Shop Atlas

> Your listing has been published. You can review your location, check the capabilities we have recorded, and suggest corrections or claim the shop profile. Share your profile if you'd like people to find you. Print Shop Atlas is a free print-industry resource, a project by PREPTA; participation does not require using PREPTA. [secure links]

Only send transactional messages justified by direct participation or other lawful basis; no unsolicited bulk marketing.

## On-site SEO distribution
- Real indexable shop and city pages with useful content, internal links and authentic structured data. An empty location shouldn't create an indexable page.
- Build OG images with data-backed names and correct capabilities; don't churn near-duplicate SEO pages at massive scale.
- Generate sitemaps only for approved published listings and supported city/category pages; suppression invalidates.
- Create editorial stories only when content has an owner, a release checklist and correct assets.
- No automated copy scraping competitors or proprietary site content.

## Analytics event dictionary (aggregate, no personal data by default)

| Event | Conditions | Avoid recording |
|---|---|---|
| `search_performed` | Search with results or zero results | Raw identifiable search queries, IP |
| `filter_applied` | Toggle relevant taxonomy | Session fingerprint |
| `profile_opened` | Published shop profile | Exact user location |
| `external_shop_click` | Valid public website CTA | Visitor identity |
| `nomination_submitted` | Server accepted pending submission | Submitted PII in analytics |
| `listing_claim_approved` | Owner affiliation approved | Evidence docs |
| `social_export_created` | Valid downloaded asset | Source upload internals |
| `prepta_resource_opened` | User intentionally chooses labeled CTA | Identifying multi-site behavior |
| `map_tiles_failed` | A map's street tiles fail in the visitor's browser, once per visit (ticket 104) | The tile, its coordinates, the page, the search, the visitor |

Build measurement only in a privacy-consistent way and review legal requirements for analytics/cookies. Report numeric outcomes after traffic; targets in spec are hypotheses.

### Measurement definitions (ticket 44, 2026-11-08; Claude's definitions, the owner may change them)
- **Stored:** a count per UTC day, event and dimension (`activity_counts`, migration 0015), nothing else: no IP, query text, place, coordinates, session, referrer or visitor. The allowed dimensions live in `lib/activity-events.ts` and in the table's own check.
- **How counted:** in the browser, by a same-origin `sendBeacon` to `/api/activity` (no cookie), so cached pages count and link prefetches do not; website, share-image download and owner-panel PREPTA links are counted by one listener (`data-activity`, `data-export`, `data-prepta`); a nomination counts on the server. Within one page, a pair counts once per context (the searched place, the profile), so changing a filter does not count the search again and Back or Forward does not count a page twice; a full reload is a new visit.
- **Dimensions:** `search_performed` results or none (a place search, recognised or not); `filter_applied` the facet (process, product, finishing, region, in_house), once per facet added; `profile_opened` search (reached from Explore, worked out in the tab's memory) or direct; `external_shop_click` card (Explore), map (the map's popover), list (a place or capability page) or profile; `map_tiles_failed` http (the tile host answered an error), network (no answer) or other (a tile the map could not use), an aborted tile not counted (ticket 104, owner's N-5: one signal among several, RUNBOOK "Tiles").
- **North-star proxy (spec §1):** profiles opened from a search, plus website clicks on Explore cards and the map: a search leading to a shop. Shown in `/admin/activity` by day and for the last 7 days against the 7 before.
- **Limits:** the counts are indicative. The beacon has no per-address limit (that would mean keeping addresses) and drops counts when the app's database pool is busy; an edge rate rule is ticket 64's. Bots without JavaScript are not counted; scripted inflation is possible.

## Marketing release acceptance
- Social cards export correctly at target dimensions; safe area on story tested; every export says what data came from.
- Launch page/press kit contains full maker disclosure; no rights-unverified shop images or fabricated count.
- Shop owners can share a link or branded card, and preview exactly what viewers receive.
- Editorial team can create a city card and a shop spotlight based on real data without a developer deploy when possible; review gates exist for public publishing.
- Community sharing plan includes a human rules review checklist and a correction-response protocol.
