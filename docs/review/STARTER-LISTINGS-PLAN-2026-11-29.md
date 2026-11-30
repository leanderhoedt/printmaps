# Starter listings: a rights-compliant plan for the first real print-shop data (2026-11-29)

**Status.** Proposal by Claude for the owner, answering `OWNER-ADR-0012-APPROVAL-2026-11-29.md` §14 ("Prepare a concrete
plan for obtaining an initial, rights-compliant real print-shop dataset") and item 9 of its §18 report list. Nothing was
acquired, recorded, downloaded or imported. No register was queried for a shop. This is product guidance, not legal
advice: §8 lists the questions for counsel and answers none of them. D-009 and D-010 stay open.

**Method.** Official pages, licences and register documentation read as web pages on 2026-11-29 (two licence PDFs read
as documents); no dataset downloaded. Each claim carries a footnote with its source. "Seen in search results" means the
page itself was not opened; "not read" means the site refused automated reading. Estimates are marked as estimates.

## 1. Recommendation in one page

- **Start with Ghent, then Antwerp.** One city, checked shop by shop, before any second city. Target: 25–40 published
  listings in Ghent, then 40–60 in Antwerp (§3). A Ghent search that returns thirty checked shops is useful; a national
  map of three hundred unchecked ones is the "stale or misleading" map docs/04 warns against.
- **How the data is made.** An editor builds the candidate list by hand, reads each shop's own website, records facts
  only (name, place, postal code, website, capabilities with provision), writes a neutral one-line description, and
  imports the batch as private drafts (FR-036). Before publication the editor checks each capability against the shop's
  own page (`check_capability`, "Editor checked · date"). A capability that cannot be checked is not published.
- **Where candidates come from in Belgium:** KBO Public Search by activity code and postal code, one manual query at a
  time[^kbo-search]; Febelgra as a data partner under written terms; nominations and claims once the site is public. No
  bulk KBO download in the pilot (§4.2 explains why the Open Data licence needs the controller first).
- **No OpenStreetMap, no platform data, no bought lists** in the pilot (§5).
- **Nothing about any shop is recorded** until the owner authorises the pilot (decision O-1). I recommend that
  authorisation waits for counsel's answers to the Belgian questions (§8, A-1 to A-4 and BE-1 to BE-4) and for the
  controller (D-010), because the KBO licence makes the licensee the GDPR controller and cannot be assigned[^kbo-lic].
- **First step now:** the owner takes decisions O-1 to O-5 (§7), sends §8's Belgian and general questions to counsel,
  and approves more taxonomy definitions (O-4). None of this processes data about a shop.

**Main source per country** (details in §4):

| Wave | Country | Candidate list | Facts that get published | Partner to approach |
|---|---|---|---|---|
| 1 | BE | KBO Public Search, manual (NACE 18.1x, 82.19) | The shop's own website, editor-checked | Febelgra |
| 1 | NL | Editor research; KvK search per record to confirm existence | The shop's own website | KVGO |
| 1 | LU | Editor research; RCS per record | The shop's own website | Not identified (§4.2) |
| 2 | US | Editor research in one county; Census CBP for sizing only | The shop's own website | PRINTING United Alliance |
| 2 | GB | Companies House free data (SIC 18110–18140, 82190) | The shop's own website | BPIF |
| 2 | CA | Editor research; no national register with activity codes found | The shop's own website | Regional associations |
| 2 | DE | Editor research; Handelsregister single lookups only | The shop's own website | bvdm regional associations |
| 2 | FR | SIRENE establishments (NAF 18.11Z–18.14Z, 82.19Z), statut P excluded | The shop's own website | UNIIC |

In every country the published facts come from the business itself (its website, or later its claim), never from a
register alone. Registers find candidates and confirm that a business exists; they say nothing about presses or
finishing.

## 2. What the product already enforces, and the gaps found

| Machinery | What it means for starter data |
|---|---|
| Imports make private drafts only (FR-036, ticket 57); rollback deletes untouched never-public drafts and suppresses published ones (ADR-0010, D-063) | A wrong batch can be withdrawn cleanly. Nothing an import makes is public. |
| Every batch records a source: name, type, URL, licence, acquisition method, capture date, attribution, allowed use (`lib/imports/fields.ts`, docs/05) | Each source in §4 must fill all eight fields. Types offered: `manual`, `shop_website`, `self_report`, `other`; OSM is deliberately not offered. |
| Imports store no email or phone (D-064, migration 0036) | Contact details reach a profile only through D-042: the owner gives them, with permission recorded. |
| Imported capabilities get `evidence_level = imported` ("Imported from {source} · {date}") | An import alone can never say "Editor checked" or "Owner reported". |
| An editor's check (`check_capability`) needs a public web address as evidence and sets "Editor checked · {date}" (ticket 51, migration 0031) | Editor research from the shop's own site fits this exactly: the evidence URL is the shop's page. |
| An approved owner edit sets "Owner reported" (FR-026) | Data a shop sends by email still imports as "Imported"; it becomes "Owner reported" after the shop claims and confirms. |
| Possible duplicates need an editor's decision (D-065); a business removed for privacy reasons needs an admin's review before it returns (D-068, D-069); erased values are refused (D-052, D-059) | Imports cannot re-create a removed listing or bring back an erased detail. |
| `countries.publication` is `closed` on production; `public` is set per country by an audited operator command after the owner's go; activation publishes no draft (ADR-0012 §2) | Drafts can be prepared safely; publication is a separate, explicit act. |
| `pnpm data:guard` fails for any position from an OSM source while the OSM credit is missing (`scripts/data-guard.ts`) | An OSM-derived batch cannot slip through unnoticed. |
| No street address is stored; `location_precision` is `exact`, `city` or `hidden`; `coordinates_source` is `manual_pin`, `official_registry` or `provider:<name>` (spec §3) | Starter listings default to `city`; exact points need a deliberate source (§6 step 5). |
| Only five process and finishing terms are approved: `digital`, `offset_sheetfed`, `foil`, `die_cutting`, `binding`; `trade` approved as a concept (D-084 §12–13; `content/taxonomy/`) | Real listings would look thin: no large format, screen print, letterpress or risograph. Decision O-4. |

**Gaps found while reading the code** (none blocks the Ghent pilot; each is noted for a decision, not built):

1. **Never-published import drafts have no retention class** (`docs/operations/RETENTION.md` lists none). A draft of a
   sole trader that never gets published would be kept indefinitely. Decision O-10.
2. **The import has no business-number column** (D-065 already notes it), so a KBO, Companies House or SIRET number is
   not kept and duplicate detection relies on name, website and point. Fine for a pilot of tens of shops.
3. **The import has no country column** until geo-expansion ticket 08; it judges places against the current Belgian
   gazetteer. Belgium works today; the US needs tickets 01–04, 08, 11 and 12 first.
4. **Shops cannot nominate or claim before launch:** every deployment is behind Vercel Authentication (D-083). Until the
   public launch, the only routes in are editor research and partner data.
5. **An unmapped CSV column is ignored** by the import (`autoMapping` in `lib/imports/rows.ts`), and the file itself is
   not stored (only its SHA-256). The editor can keep each capability's evidence URL in an extra column of their own
   copy and type it into the capability check. No code change needed.

## 3. The target: accuracy and local density first

**Why Ghent.** The gazetteer and tests already handle Ghent, Gent and Gand (FR-054); the brand prototype basemap was
Ghent (D-030); docs/04 asks for "one dense region/city cluster where manual verification is feasible". One editor who
reads Dutch can check every shop. Antwerp follows in the same language; Brussels later, with an editor who reads French
as well (D-084 §9: no invented language expertise).

**Size, estimated.** No count of Ghent print shops was read (that would mean querying a register for real businesses,
which waits for O-1). Rough reasoning from published sector figures:

- Germany has about 6,000 printing companies by the bvdm's count[^bvdm], about 7 per 100,000 people.
- Ghent (roughly 270,000 people) would then hold about 20 printing companies in NACE 18.1, Antwerp (roughly 540,000)
  about 40.
- Copy and quick-print shops are classified elsewhere: small-run quick printing is NACE 82.19, not 18.12[^naf]. Sign
  makers, textile printers and studio printers are often coded under other activities. Assume up to as many again.
- Expect a third to a half of candidates to fall out: closed, no public presence, in-house print rooms that take no
  outside work, holding companies, duplicates, or home-based traders without a trading identity.

So Ghent: about 40–60 candidates, **25–40 published**. Antwerp: about 70–100 candidates, **40–60 published**. Together
60–100 checked listings in Flanders, inside docs/04's "100–200 candidate shops" planning range. The candidate count
from step 4 replaces this estimate.

**US.** One county, chosen by the owner (O-11), **40–60 published**. Census County Business Patterns gives
establishment counts by NAICS and county[^cbp], so the owner can compare counties before choosing. CBP counts only
establishments with paid employees, so one-person shops are missing from it.

**Exit criteria before the next city** (proposed): at least 20 published listings in the city; every published
capability editor-checked or owner-reported; every report, correction and privacy request decided; a second person has
checked 20 or more profiles (launch checklist, "Data rights and sources").

## 4. Sources compared

### 4.1 Sources that apply in every country

| Source | Terms | What it gives | Fit |
|---|---|---|---|
| **The shop's own submission**: nomination (`/add-shop`, FR-020) and claim (FR-024–028) | The shop's own act; the controller informs it at collection | Name, place, website; after a claim, owner-reported capabilities and permitted contact details (D-042) | Best evidence and the cleanest legal footing. Only after the public launch (gap 4). The long-term main source in every country. |
| **Editor research from the shop's own website** | Facts are read, not copied: no text, photos or logos (docs/05; SPEC-AUDIT R-05; FR-016). Pages read by a person; the server never fetches submitted URLs (R-12) | Trading name, town, website, the processes and finishing the shop advertises, whether it says production is in-house | Main pre-launch source everywhere. Slow (§6) but accurate, and the evidence URL is exactly what `check_capability` records. |
| **Trade associations as data partners** under a written agreement | Whatever the agreement grants. Their public member finders are their databases (§5) | Member names and towns; sometimes activity filters | A partner can tell members and invite them to claim. Membership must not affect ranking (FR-032). Joining an association as a paying member is not proposed. |
| **Official business registers** | Per country (§4.2, §4.3) | Legal name, legal form, activity code, an address that may be a registered office | Candidate lists and existence checks only. An activity code is never mapped to a capability ("Never infer a service", spec §3). |
| **OpenStreetMap** | ODbL: "If you alter or build upon our data, you may distribute the result only under the same license"[^osm] | Tags such as `craft=printer` and `shop=copyshop`, which docs/05 says are not synonymous; uneven quality | Not in the pilot (DP-25, ADR-0012 §3). The OSMF's collective-database guideline says a proprietary list merged and deduplicated with OSM data "would not be covered", so share-alike may reach the whole listing database[^osm-coll]. Extracts under 100 features are insubstantial only if "one-off and not repeated"[^osm-sub]. Counsel (OSM-1 to OSM-4 in §8). |

### 4.2 Wave 1: Belgium, Netherlands, Luxembourg

**Belgium**

| Source | Licence or terms | Contents | Reuse conditions | Fit |
|---|---|---|---|---|
| **KBO/BCE Public Search** by activity[^kbo-search] | Public web service; its disclaimer was not read | Search by "Activity code(s) 2025", municipality or up to four postal codes, and entity type (natural person, legal person, establishment unit); active entities only | Not stated on the search page (BE-2) | **Pilot candidate list.** An editor runs a few queries (Ghent's postal codes × NACE 18.1x and 82.19) and screens each result by hand. No bulk data held. |
| **KBO/BCE Open Data** (bulk CSV, daily)[^kbo-page] | "Licence OPEN DATA : conditions d'utilisation"[^kbo-lic]: free (art. 7); "droit personnel et non exclusif" (2.6); not assignable or subcontracted (art. 11); Belgian law | Enterprise number, names ("Pour les entités enregistrées personnes physiques, il s'agit des nom et prénom"), registered office for legal persons only, **establishment units with their own address**, Nacebel codes with version and type (main, secondary, auxiliary), a contact-data entry the catalogue does not detail[^kbo-cat] | Licensee is controller and must guarantee objection, access and rectification (2.1); personal data, which "notamment" includes all data on natural-person entities, may not be used "à des fins de marketing direct" (2.2); reuse only for the purpose given at registration (2.3); data not altered (2.7); show "la source ainsi que la date de mise à jour" (2.8) | Useful later for Belgium-wide candidate lists. Needs a registered licensee (the controller, D-010), a stated purpose and counsel on 2.2 and 2.3 (BE-1). Not for the pilot. |
| **Febelgra** (Belgian graphic-industry federation) | Its finder shows "our members"; no directory-specific terms seen, only a site-wide copyright line[^febelgra] | About 220 entries on one page, some not printers (insurers, an office-supplies firm, schools); name, street address, town; filters for activities such as Drukkerij, Prepress, Sign & print | No reuse without a written agreement (database right, §5) | **Partner.** Ask Febelgra to tell members about the atlas and invite them to nominate and claim, or to share member data under written terms (§6 step 3). |

Activity codes: NACE-BEL 2025 is being introduced from 1 January 2025[^nacebel]; the KBO stores a version per code[^kbo-cat],
so a search must cover both the 2008 and 2025 codes for printing (18.11, 18.12, 18.13, 18.14) and for small-run quick
printing (82.19)[^naf]. The 2025 numbers were not checked against Statbel's correspondence table and must be before the
first query.

**Netherlands**

| Source | Licence or terms | Contents | Fit |
|---|---|---|---|
| **KvK Business Register Open Data Set**[^kvk-open] | CC BY 4.0; free; "It is not permitted to enrich this HVDS in such a way that the data can be traced back to an individual person" | BV and NV only; no company name, no KvK number, "only the first two digits of the postcode"; SBI activities; "Data from sole proprietorships" not provided | Counts by SBI code and two-digit postcode region only. No candidates. |
| **KvK search** on kvk.nl[^kvk-search] | Per-record lookup; reuse rules not stated on the help page; more than 50 results points to the paid API | Name, KvK number, branch number, legal form, address, an activity description when the business gave one | Existence checks for a shop already found. Not a candidate list. Extracts and the API cost money. |
| **KVGO** | "ruim 600 bedrijven in de grafische sector"; a "Ledenoverzicht" link exists, contents not seen[^kvgo] | Members, from freelancers to large firms | **Partner**, as Febelgra. |

Main source: editor research, with KVGO as partner. No free register in the Netherlands names its businesses in bulk.

**Luxembourg**

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **RCS** (Luxembourg Business Registers)[^lu-ej] | Public register; filed documents free to view after login; extracts and certificates "available for a fee"; no bulk or open-data terms on the e-Justice page | Name, registered office, legal representatives, accounts; natural-person traders must register; NACE codes not mentioned | Existence checks only. |
| Associations | None found for printing in particular. The Chambre des Métiers represents crafts (seen in search results); whether printing is among them was not checked | | Ask the Chambre des Métiers whether it can tell printing members (O-7). |

Luxembourg is small. It can follow Belgium with editor research in Luxembourg City and Esch-sur-Alzette once an editor
reading French or German is named.

### 4.3 Wave 2: United States, United Kingdom, Canada, Germany, France

**United States** (each state runs its own registry; there is no national business register)

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **County Business Patterns**[^cbp] | US Census Bureau statistics | Establishment counts, employment and payroll by NAICS and county, ZIP code or metro area; establishments with paid employees only | Sizing a county before choosing it (O-11). No names. |
| **State business registries**, for example Oregon's "Active Businesses – ALL"[^oregon] | Per state; that catalogue entry gives no licence (seen in search results) | Legal entities, principal place of business, registered agent, authorised representative (names of people); no industry code noted | Existence checks only. |
| **PRINTING United Alliance** directory[^pua] | Members only ("Want to add your company? Join PRINTING United Alliance"); no terms of use on the page | Member profiles "including contact information and services offered"; also suppliers and distributors | **Partner**, not a source to copy. |

Activity codes (NAICS 323): 323111 Commercial Printing (except Screen and Books), 323113 Commercial Screen Printing,
323117 Books Printing, 323120 Support Activities for Printing[^naics]. Main source: editor research in one county, with
PRINTING United Alliance or its local affiliate as partner.

**United Kingdom**

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **Companies House company data product**[^ch] | Free monthly bulk snapshot; "We impose no rules or requirements on how the information on the public register is used … You are responsible for complying with any applicable data protection, copyright and other legislation" | Company type, **registered office address**, SIC code, status, previous names | Candidate frame for limited companies: SIC 18110, 18121, 18129, 18130, 18140 and 82190[^sic]. The registered office is often an accountant's address, so the town comes from the shop's own site. A bulk download, so it waits for an owner decision and runs on GitHub's network, never the owner's connection (ADR-0012 §3). |
| Sole traders | Not on Companies House: "You can start trading straight away without registering"[^soletrader] | | Found only by editor research or nomination. |
| **BPIF** "Find a Printer" member directory | A membership benefit (seen in search results[^bpif]) | | **Partner.** |

**Canada**

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **Federal Corporations** (Corporations Canada)[^cacorp] | Open Government Licence – Canada (seen in search results) | Federal corporations: status, registered office, directors; an industry field not confirmed | Existence checks for federal corporations only; most small shops register provincially. |
| **Open Database of Businesses** (Statistics Canada)[^odbus] | Not read (the site refused automated reading) | Search results describe a NAICS field and municipal and provincial inputs | Check by hand before relying on it. |
| Associations | The Canadian Printing Industries Association is restructuring; membership now runs through regional associations such as Print Forward (British Columbia); Alberta's association was dissolved in March 2026 (trade press, seen in search results[^cpia]) | | Partner search per province. |

Main source: editor research in one city, Canadian kilometres and FSA postal warnings (ADR-0012 §6, §8).

**Germany**

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **Handelsregister** | Automated retrieval must be technically limited "jeweils nur einzeln für jedes Registerblatt" and "keine gezielte Suche nach natürlichen Personen" (§ 52 HRV)[^hrv52]; the e-Justice page (2022) mentions no activity codes[^de-ej] | Registered facts of merchants and companies | Single lookups to confirm a shop found otherwise. No candidate list. |
| **bvdm** | 8 regional associations; "6.000" for the printing industry; a members' login, no public member search seen[^bvdm] | | **Partner** through the regional associations. |

Main source: editor research and the regional associations. Many German shop websites carry an Impressum with the
owner's name and address; editors use it to confirm identity, never to publish a person's details (DE-2).

**France**

| Source | Terms | Contents | Fit |
|---|---|---|---|
| **Base Sirene** (INSEE)[^sirene] | Licence Ouverte / Open Licence 2.0; monthly stock files, daily updates through the API | Legal units and **establishments** (each with its own address and NAF code; a NAF 2025 code is being added) | **Candidate frame**: establishments in NAF 18.11Z–18.14Z and 82.19Z in one commune. 18.12Z excludes small-run quick printing (82.19Z)[^naf]. |
| Statut de diffusion "P" | A natural person may ask that the data "ne puissent être utilisées par des tiers … à des fins de prospection, notamment commerciale" (art. A123-96 Code de commerce)[^sirene-p]; for them "l'identité de l'entrepreneur …, l'adresse dans la commune et la géolocalisation seront masquées"[^sirene] | | **Exclude every P unit** from candidate lists (FR-1). |
| **UNIIC** | "l'organisation professionnelle patronale nationale" of printing; no public member directory seen[^uniic] | | **Partner.** |

SIRENE is the strongest open register in either wave: open licence, trading establishments, activity codes. It is
still only a candidate list; the published facts come from the shop's own site.

## 5. What is not allowed

1. **Google Maps, in any form.** The platform terms forbid customers to "copy and save business names, addresses, or
   user reviews" and to "create content based on Google Maps Content" (§ 3.2.3, last modified 26 August 2026)[^gmp]. The
   end-user terms forbid using Google Maps "to create or augment any other mapping-related dataset (including … business
   listings database …)" (last modified 27 January 2026)[^gmaps]. This covers copying by hand as well as scraping, and
   Google geocodes (R-03).
2. **Other platforms and directories** whose terms forbid reuse, or whose contents are a protected database: Yelp,
   Facebook, Instagram, LinkedIn, Gouden Gids/Pages d'Or, Kompass, Europages, Companyweb, North Data, and the
   associations' own finders. The database right covers extraction of "a substantial part", and "repeated and
   systematic extraction" of insubstantial parts (Directive 96/9/EC art. 7(1), 7(5))[^dbdir]; SPEC-AUDIT R-06.
3. **Bulk imports without the owner's authorisation** and a complete source record (D-084 §14; docs/05).
4. **OpenStreetMap imports** before counsel (DP-25, ADR-0012 §3, `data:guard`).
5. **Bought lists** and paid data (owner's cost boundary, D-084 §3 and §15).
6. **Fabricated data**: no invented shops, capabilities, descriptions, counts or photos; no AI-written listing facts;
   no capability inferred from an activity code or from a word on a page (spec §3); no synthetic shop in production
   (ADR-0012 §2).
7. **Automated crawling of shop websites.** Editors read pages; the server never fetches submitted URLs (R-12).
8. **Copying text, photos or logos** from a shop's site (R-05, FR-016). Images only through the media flow with
   recorded rights.
9. **Personal contact details beyond D-042.** Imports store none (D-064). A sole trader's personal name is not
   published unless it is the trading name (A-1).
10. **Using register personal data for marketing**: KBO personal data never for direct marketing (licence art. 2.2);
    SIRENE P units never for prospection; no listing data for PREPTA sales (R-15; docs/04).

## 6. The pilot, step by step

Owner decisions are marked **[O-n]** (§7). Effort is editor time unless stated.

| Step | What happens | Depends on | Effort |
|---|---|---|---|
| 1 | Owner decides O-1 to O-5; counsel gets §8's general and Belgian questions. | - | Owner: about 2 h |
| 2 | Owner approves the definitions of the next taxonomy terms a Ghent shop is likely to show (O-4), through the existing approval process. | O-4 | Owner: 1–2 h; Claude prepares the pack |
| 3 | Owner (or someone the owner names) writes to Febelgra: what the atlas is, the PREPTA maker credit, that membership never affects ranking, and two options: tell members and invite them to claim at launch, or share member data under written terms. A draft agreement covers licence, attribution wording, members' notice, corrections and removal, no exclusivity, no data back to the association, no PREPTA sales use. | O-7; counsel for the agreement (A-6) | 2–4 h plus counsel |
| 4 | After the owner's go (O-1): the editor runs KBO Public Search for Ghent's postal codes and NACE 18.1x and 82.19 (2008 and 2025 codes), adds Febelgra's members if agreed and shops the editor knows, and screens each candidate against its own website. Rejected candidates are not kept. | O-1, O-3, BE-1, BE-2 | about 10 min per candidate; 50 candidates ≈ 8 h |
| 5 | For each kept shop the editor fills one CSV row: name as the shop trades, place, postal code, website, a neutral description written by the editor, capabilities with provision (`in_house` only where the shop's own site says production is its own; otherwise `unknown`), no email or phone. Precision `city` by default [O-9]; exact only for a clear commercial shopfront with a point from an approved source (§6 note). The evidence URL of each capability goes in an extra column the import ignores. | O-4, O-9 | 30–45 min per shop; 30 shops ≈ 20 h |
| 6 | Dry run on production in `/admin/imports` (BE is `closed`, so nothing can publish). Source record: type `shop_website`, name such as "Editor research of shops' own websites, Ghent", licence "facts read from each business's own public website; no text or images copied", acquisition "manual, one shop at a time", the capture date, allowed use "listing facts for a moderated directory". Possible duplicates decided (D-065). Then import. | O-1 | 1 h |
| 7 | The editor checks each capability with its evidence URL ("Editor checked · date"). Unchecked capabilities are removed before publication [O-5]. A second person reviews at least 20 profiles (launch checklist). | - | 10 min per shop ≈ 5 h, plus review 4 h |
| 8 | Notice to each shop [O-6]: a one-to-one email about its own listing, sent from a named person, saying what will be published, where the facts came from, how to correct or decline, and that it can claim the listing; no PREPTA promotion. A 14-day window before publication. Declines are honoured at once. | O-6; A-2, A-3, BE-3 | 5 min per shop plus replies ≈ 5 h |
| 9 | Owner's go to publish Belgium: D-009, D-010, the launch gates, counsel for Belgium and the named reviewers (ADR-0012 §10). The operator sets BE to `public`; the editor publishes the checked drafts. Methodology and About drop the "no licensed data has been imported yet" sentences (launch checklist). | Public launch | Operator: minutes |
| 10 | Shops are invited to claim; corrections, reports and privacy requests are worked through. Measure against §3's exit criteria after four weeks. | - | ongoing |
| 11 | Antwerp, the same way. | Exit criteria met | ≈ 60 h |
| 12 | One US county [O-11], the same way in English: candidates from editor research and the partner, CBP only for sizing. | Tickets 01–04, 08, 11, 12; counsel for the US; O-11; a named English-language editor | ≈ 60–70 h |

**Totals (estimates):** Ghent about 45 editor hours plus a few owner hours; Antwerp about 60; a US county about 60–70.
No engineering is needed for Ghent. The US depends on the geographic tickets already planned.

**Exact points (note to step 5).** An exact point needs a source the product may store (R-03). Options to verify per
country before use: the owner's own confirmation after a claim; an official address register with a confirmed licence,
for example the Netherlands' BAG (CC0 1.0, seen in search results[^bag]) or France's Base Adresse Nationale (Licence
Ouverte, seen in search results[^ban]). Flanders' address register asks for "Bron: Digitaal Vlaanderen" but its catalogue
page names no licence and says "De gegevens zijn beschermd door het auteursrecht"[^vl-adr], so it is not used until that is
clear. Whether an editor may place a pin by eye on the OSM-derived basemap is a counsel question (OSM-3 in §8). Until then,
`city` precision: the listing shows at the town's reference point and ranks by the D-028 expected distance.

## 7. Owner decisions

| ID | Decision | Recommendation |
|---|---|---|
| O-1 | Authorise real-data work for the Ghent pilot (§14 allows no acquisition beyond existing authorisation), and when | After counsel's answers to A-1–A-4 and BE-1–BE-4 and the controller (D-010) |
| O-2 | Pilot cities | Ghent, then Antwerp; Brussels later with a French-reading editor |
| O-3 | Sole traders in the pilot | Include those with a public trading identity (own trading name and website); trading name only; `city` precision when the premises may be a home |
| O-4 | Taxonomy breadth before the pilot | Approve definitions for the terms Ghent shops are likely to show, for example `large_format`, `screen_print`, `risograph`, `letterpress`; otherwise listings carry at most five capabilities |
| O-5 | Capabilities published in the pilot | Editor-checked only; drop any the editor cannot check |
| O-6 | How shops are informed | One-to-one notice before publication, 14 days to correct or decline, subject to counsel (A-2, A-3) |
| O-7 | Associations to approach, who signs, what is offered | Febelgra first, then KVGO; no fees, no ranking effect, no data back to them |
| O-8 | KBO Open Data bulk registration | Not for the pilot; reconsider for Belgium-wide expansion once the controller exists |
| O-9 | Location precision rule | `city` by default; `exact` only from the owner after a claim or an approved address source |
| O-10 | Retention for never-published drafts | Add a retention class (for example, deleted 6 months after import unless published), built as a small migration and test |
| O-11 | US county and timing | Choose by PREPTA's marketing priority and CBP counts; one county with roughly 50–150 NAICS 323 establishments |
| O-12 | Named editors per language | Required before each country's `public` (ADR-0012 §10) |
| O-13 | OpenStreetMap | Keep out until counsel answers OSM-1 to OSM-4 in §8 |

## 8. Questions for counsel

Not answered here. Grouped by jurisdiction; "A" applies everywhere.

**All jurisdictions**

- A-1. Lawful basis for listing a business, including a sole trader, from facts on its own public website without its
  consent (GDPR art. 6(1)(f) and its equivalents[^gdpr]); which fields are necessary; whether a sole trader's trading
  name that contains a personal name may be shown.
- A-2. The information duty for data not obtained from the business (GDPR art. 14): a one-to-one notice before
  publication, a notice at publication, or a public notice under art. 14(5)(b) (SPEC-AUDIT G-11). Timing.
- A-3. Whether a one-to-one email inviting a business to check or claim its listing, on a site that carries "A project by
  PREPTA", is direct marketing under each country's e-privacy rules, and what wording keeps it a service message.
- A-4. Facts read from a shop's website (name, town, processes it advertises): confirm they may be recorded and published
  as facts, with descriptions written by editors.
- A-5. Storage limitation for never-published drafts and rejected candidates (O-10).
- A-6. The data-sharing agreement with an association: roles (controller, joint controller, processor), members' notice,
  attribution, termination and removal.
- A-7. Which entity is controller (D-010), and so which entity registers for register licences and signs partner terms.

**Belgium**

- BE-1. KBO Open Data licence: what purpose to register (art. 2.3); whether contacting a business found through it, to
  tell it about its listing, is "marketing direct" with personal data (art. 2.2), above all for natural-person entities;
  whether an editor acting for the licensee is a forbidden subcontracting (art. 11).
- BE-2. Whether manual use of KBO Public Search results to find candidates is reuse under the Open Data licence or other
  terms, and whether the "source and update date" mention (art. 2.8) applies to listings whose published facts come from
  the shop's own site.
- BE-3. Belgian rules on unsolicited electronic messages to legal persons and to natural persons trading as sole traders.
- BE-4. Febelgra's member finder: database right; terms for sharing member data.

**Netherlands**

- NL-1. Use of single KvK search results to confirm a business exists; any KvK reuse rule.
- NL-2. Dutch rules on unsolicited email to businesses and to eenmanszaken.
- NL-3. The KvK open data set's ban on re-identification: confirm aggregate counts by SBI and region are fine.

**Luxembourg**

- LU-1. Reuse of RCS information consulted one record at a time.
- LU-2. The CNPD's view on listing natural-person traders.

**United States**

- US-1. Which state comprehensive privacy laws could apply to a directory that lists sole proprietors (thresholds,
  business-to-business and publicly-available-information exemptions), for the chosen county's state.
- US-2. State data-broker registration laws: whether a free business directory that lists sole proprietors needs to
  register in any state.
- US-3. Whether a listing notice is a "commercial electronic mail message" under CAN-SPAM, which "makes no exception for
  business-to-business email"[^canspam].

**United Kingdom**

- GB-1. UK GDPR basis and information duty for sole traders and partnerships.
- GB-2. PECR: the ICO says "Sole traders and some partnerships are treated as individuals" for email marketing[^ico];
  whether a listing notice to them is marketing.
- GB-3. Use of Companies House data as a candidate list, given "We impose no rules or requirements" but data protection
  still applies[^ch].
- GB-4. The UK database right for BPIF's directory and any partner data.

**Canada**

- CA-1. PIPEDA and provincial private-sector laws for a listing and a notice; whether business contact information is
  outside PIPEDA for this use.
- CA-2. Quebec's private-sector act as amended by Law 25, and French-language requirements for communications with
  Quebec businesses.
- CA-3. CASL: whether a listing notice is a commercial electronic message, and whether implied consent from a
  conspicuously published address covers it (CRTC guidance[^casl]).

**Germany**

- DE-1. Single Handelsregister lookups to confirm a business (§ 52 HRV).
- DE-2. Use of a website's Impressum to confirm identity; what of it may be published.
- DE-3. German rules on unsolicited email to businesses (UWG), applied to a listing notice.

**France**

- FR-1. SIRENE: confirm that excluding every statut P unit meets art. A123-96 Code de commerce; whether a directory
  listing of an entrepreneur individuel with full diffusion is "prospection"; the Licence Ouverte attribution wording.
- FR-2. CNIL rules on email to professionals, applied to a listing notice.

**OpenStreetMap (all jurisdictions)**

- OSM-1. If OSM tags are used only as leads, and every published fact is then taken from the shop's own site, is the
  listing database a Derivative Database under the ODbL?
- OSM-2. Does the "Substantial" guideline (fewer than 100 features, one-off) help when each city is a new extraction?
- OSM-3. Is a point an editor places by eye on the atlas's OSM-derived basemap (Protomaps tiles, D-057) OSM-derived data?
  The OSMF's geocoding guideline treats a database built from geocoding results that holds a substantial part of OSM as
  a Derivative Database[^osm-geo].
- OSM-4. If OSM data were imported, what share-alike obligations attach to the public API and exports (FR-046)?

## 9. Cost

Free: KBO Public Search and KBO Open Data (licence art. 7); the KvK open data set; Companies House's company data
product; Base Sirene; Census CBP; per-record register lookups in BE, NL, DE and LU (filed documents in LU after login).
The existing import, check and claim flows need no new service.

Costs money, and is not proposed: KvK extracts and the KvK API (a monthly subscription per key plus a fee per request,
seen in search results); LBR extracts and certificates[^lu-ej]; Companies House's XML gateway (£4.70 a month plus
charges)[^ch]; association memberships; commercial lists (Kompass, Dun & Bradstreet and the like); Google Places.

The real cost is editor time: about 45 hours for Ghent, 60 for Antwerp, 60–70 for a US county (§6). Counsel's fees are
outside this plan.

## Sources

All read on 2026-11-29 unless marked.

[^kbo-search]: FPS Economy, CBE Public Search, "New search by activity",
    https://kbopub.economie.fgov.be/kbopub/zoekactiviteitform.html?lang=en
[^kbo-page]: FPS Economy, "CBE Open Data" (registration, daily complete and update files),
    https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/cbe-open-data
[^kbo-lic]: "Licence OPEN DATA : conditions d'utilisation", arts. 2.1–2.9, 7, 11, 12,
    https://economie.fgov.be/sites/default/files/Files/Entreprises/BCE/Licence-BCE-Open-Data-Conditions-d-utilisation.pdf
[^kbo-cat]: "Catalogue des données réutilisables dans le cadre de la licence « Opendata »",
    https://economie.fgov.be/sites/default/files/Files/Entreprises/BCE/Catalogue-des-donnees-reutilisables-BCE-opendata.pdf
[^nacebel]: Statbel, NACE-BEL 2025, https://statbel.fgov.be/en/about-statbel/methodology/classifications/nace-bel-2025
[^naf]: INSEE, "Sous-classe 18.12Z : Autre imprimerie (labeur)" (excludes small-run quick printing, 82.19Z),
    https://www.insee.fr/fr/metadonnees/nafr2/sousClasse/18.12Z
[^febelgra]: Febelgra, "Zoek een grafisch bedrijf", https://www.febelgra.be/nl/zoek-een-grafisch-bedrijf (entries counted
    on one page; not copied)
[^kvk-open]: KVK, "KVK Business Register Open Data Set", https://kvk.nl/en/ordering-products/kvk-business-register-open-data-set
[^kvk-search]: KVK, "Uitleg over zoeken op KVK.nl", https://www.kvk.nl/zoeken/uitleg-over-zoeken-op-kvknl/
[^kvgo]: KVGO home page, https://kvgo.nl/
[^lu-ej]: European e-Justice Portal, business registers, Luxembourg (last updated 25/02/2026),
    https://e-justice.europa.eu/topics/registers-business-insolvency-land/business-registers-eu-countries/lu_en
[^cbp]: US Census Bureau, County Business Patterns, About, https://www.census.gov/programs-surveys/cbp/about.html
[^oregon]: data.gov catalogue, Oregon "Active Businesses – ALL", https://catalog.data.gov/dataset/active-businesses-all
    (seen in search results)
[^pua]: PRINTING United Alliance membership directory, https://directory.printing.org/
[^naics]: US EPA, "Printing and Publishing North American Industry Classification System Codes",
    https://www.epa.gov/air-emissions-monitoring-knowledge-base/printing-and-publishing-north-american-industry
[^ch]: Companies House, "Companies House data products" (last updated 25 October 2022),
    https://www.gov.uk/guidance/companies-house-data-products
[^sic]: Companies House, condensed SIC 2007 list, https://resources.companieshouse.gov.uk/sic/
[^soletrader]: GOV.UK, "Set up a business: legal structures", https://www.gov.uk/business-legal-structures
[^bpif]: BPIF, "BPIF Membership Services" brochure ("Registration on Find A Printer (member directory)"),
    https://www.britishprint.com/downloads/managed/Membership_2024/BPIF_Membership_Services_02.04.24.pdf (seen in
    search results)
[^cacorp]: Open Government Portal, "Federal Corporations",
    https://open.canada.ca/data/en/dataset/0032ce54-c5dd-4b66-99a0-320a7b5e99f2 (seen in search results)
[^odbus]: Statistics Canada, "The Open Database of Businesses",
    https://www150.statcan.gc.ca/n1/pub/21-26-0003/212600032023001-eng.htm (not read)
[^cpia]: PrintCAN news, 23 March 2026, https://www.printcan.com/news/2026/20260323919.shtml (seen in search results)
[^hrv52]: Handelsregisterverordnung § 52, https://www.gesetze-im-internet.de/hdlregvfg/__52.html
[^de-ej]: European e-Justice Portal, business registers, Germany (last update 26/09/2022),
    https://e-justice.europa.eu/topics/registers-business-insolvency-land/business-registers-eu-countries/de_en
[^bvdm]: Bundesverband Druck und Medien, home page ("Zahlen und Fakten"), https://www.bvdm-online.de/
[^sirene]: data.gouv.fr, "Base Sirene des entreprises et de leurs établissements (SIREN, SIRET)",
    https://www.data.gouv.fr/datasets/base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret
[^sirene-p]: data.gouv.fr, "API Sirene dont unités à diffusion partielle",
    https://www.data.gouv.fr/dataservices/api-sirene-dont-unites-a-diffusion-partielle
[^uniic]: UNIIC home page, https://www.uniic.org/
[^osm]: OpenStreetMap, "Copyright and License", https://www.openstreetmap.org/copyright
[^osm-coll]: OSMF, Collective Database Guideline (endorsed 2016-06-17),
    https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline
[^osm-sub]: OSMF, Substantial Guideline (endorsed 2014-06-06),
    https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline
[^osm-geo]: OSMF, Geocoding Guideline (endorsed 2017-08-24),
    https://osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline
[^gmp]: Google Maps Platform Terms of Service, § 3.2.3 (last modified August 26, 2026),
    https://cloud.google.com/maps-platform/terms
[^gmaps]: Google Maps End User Additional Terms of Service (last modified January 27, 2026),
    https://www.google.com/help/terms_maps/
[^dbdir]: Directive 96/9/EC, art. 7, read at https://www.legislation.gov.uk/eudr/1996/9/article/7 (EUR-Lex refused
    automated reading)
[^gdpr]: Regulation (EU) 2016/679, arts. 6 and 14, https://eur-lex.europa.eu/eli/reg/2016/679/oj (not read: EUR-Lex
    refused automated reading; article numbers only)
[^ico]: ICO, "Electronic mail marketing",
    https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/electronic-mail-marketing/
[^canspam]: FTC, "CAN-SPAM Act: A Compliance Guide for Business",
    https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
[^casl]: CRTC, guidance on implied consent, https://crtc.gc.ca/eng/com500/guide.htm (seen in search results)
[^bag]: data.overheid.nl, "Basisregistratie Adressen en Gebouwen (BAG)",
    https://data.overheid.nl/dataset/basisregistratie-adressen-en-gebouwen--bag- (seen in search results)
[^ban]: data.gouv.fr, "Base Adresse Nationale (BAN)", https://www.data.gouv.fr/datasets/base-adresse-nationale (seen in
    search results)
[^vl-adr]: Vlaanderen, "Gebouwen- en adressenregister – adressen",
    https://www.vlaanderen.be/datavindplaats/catalogus/gebouwen-en-adressenregister-adressen
