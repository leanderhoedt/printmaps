-- Labelled synthetic demo data (TEST-SEAMS §2). The taxonomy rows below only satisfy the capability foreign keys:
-- `pnpm content:sync` (run by `pnpm db:reset`) replaces them with content/taxonomy (ticket 03).
-- Every shop is `is_demo`, named "Demo …", with a `.example` website.
-- Never real businesses. Ticket 06 replaces this with the full fixture set D01–D22.

insert into public.sources (id, source_type, name, license, attribution) values
  ('b0000000-0000-4000-8000-000000000001', 'other', 'Demo fixtures', 'Synthetic test data (no licence needed)', 'Print Shop Atlas demo fixtures');

-- Fixture gazetteer (ticket 05, FR-054.5): five municipalities, labelled, local only. Names, postal codes and official
-- languages are public facts. Reference points are approximate town-centre squares, and land areas are the documented
-- fixture values (TEST-SEAMS §2, from before Antwerp absorbed Borsbeek in 2025; Rotterdam: land area without water,
-- approximate). Postal codes: the codes each BE municipality uses, from general knowledge, not checked against bpost; a
-- code can serve several municipalities (Brussels shares 1040 and 1050 with Etterbeek and Ixelles). Rotterdam has only
-- a subset of its NL codes. Production uses the licensed gazetteer (D-009, docs/GAZETTEER.md). Official names follow
-- each municipality's official languages; exonyms are aliases.
insert into public.sources (id, source_type, name, license, attribution, version) values
  ('b0000000-0000-4000-8000-000000000002', 'other', 'Fixture gazetteer (labelled, local only)',
   'Public facts compiled by hand for tests; not a licensed gazetteer', 'Print Shop Atlas test fixtures',
   'fixture-2026-10-31');

insert into public.places (id, slug, country, region, province, municipality, name_en, name_nl, name_fr, name_de,
                           aliases, postal_codes, reference_point, land_area_km2, source_id) values
  ('a0000000-0000-4000-8000-000000000001', 'ghent', 'BE', 'Flemish Region', 'East Flanders', 'Gent', 'Ghent', 'Gent',
   null, null, '{Gand}', '{9000,9030,9031,9032,9040,9041,9042,9050,9051,9052}',
   extensions.st_point(3.7250, 51.0540, 4326)::extensions.geography, 156, 'b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000002', 'antwerp', 'BE', 'Flemish Region', 'Antwerp', 'Antwerpen', 'Antwerp',
   'Antwerpen', null, null, '{Anvers}', '{2000,2018,2020,2030,2040,2050,2060,2100,2140,2150,2170,2180,2600,2610,2660}',
   extensions.st_point(4.3997, 51.2213, 4326)::extensions.geography, 204, 'b0000000-0000-4000-8000-000000000002'),
  -- The City of Brussels, one of the 19 municipalities of the Brussels-Capital Region. "Brussels" can mean either;
  -- the region is not a place in the gazetteer (docs/GAZETTEER.md, ambiguous names).
  ('a0000000-0000-4000-8000-000000000003', 'brussels', 'BE', 'Brussels-Capital Region', null, 'Bruxelles / Brussel',
   'Brussels', 'Brussel', 'Bruxelles', null, '{Brüssel,Brussel-Stad,Bruxelles-Ville,City of Brussels}',
   '{1000,1020,1040,1050,1120,1130}', extensions.st_point(4.3525, 50.8467, 4326)::extensions.geography, 32.6,
   'b0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000004', 'liege', 'BE', 'Walloon Region', 'Liège', 'Liège', 'Liège', null, 'Liège',
   null, '{Luik,Lüttich}', '{4000,4020,4030,4031,4032}',
   extensions.st_point(5.5735, 50.6455, 4326)::extensions.geography, 69, 'b0000000-0000-4000-8000-000000000002'),
  -- Netherlands: fits the same schema (spec §0.3), but NL is not a coverage country, so a shop here has no map point.
  ('a0000000-0000-4000-8000-000000000005', 'rotterdam', 'NL', null, 'South Holland', 'Rotterdam', 'Rotterdam',
   'Rotterdam', null, null, '{}', '{3011,3012,3013,3014,3015,3016}',
   extensions.st_point(4.4792, 51.9225, 4326)::extensions.geography, 208.8, 'b0000000-0000-4000-8000-000000000002');

insert into public.taxonomy_terms (id, kind, label, sort, active) values
  ('offset_sheetfed', 'process', 'Offset (sheetfed)', 20, false),
  ('digital', 'process', 'Digital', 10, false),
  ('binding', 'finishing', 'Binding', 60, false),
  ('foil', 'finishing', 'Foil', 10, false),
  ('die_cutting', 'finishing', 'Die cutting', 30, false);

insert into public.shops (id, slug, name, place_id, postal_code, location, location_precision, website, listing_status,
                          claim_status, claimed_at, last_checked_at, last_owner_update_at, is_demo) values
  ('d0000000-0000-4000-8000-000000000001', 'demo-print-house-01', 'Demo Print House 01', 'a0000000-0000-4000-8000-000000000001',
   '9000', extensions.st_point(3.7310, 51.0555, 4326)::extensions.geography, 'exact', 'https://demo-print-house-01.example',
   'published', 'approved', '2026-08-14', '2026-09-03', '2026-10-12', true),
  ('d0000000-0000-4000-8000-000000000017', 'demo-draft-17', 'Demo Draft 17', 'a0000000-0000-4000-8000-000000000001',
   '9000', extensions.st_point(3.7180, 51.0480, 4326)::extensions.geography, 'exact', 'https://demo-draft-17.example',
   'draft', 'unclaimed', null, null, null, true);

insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at) values
  ('d0000000-0000-4000-8000-000000000001', 'offset_sheetfed', 'in_house', 'editor_verified', null, '2026-09-03'),
  ('d0000000-0000-4000-8000-000000000001', 'digital', 'in_house', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'binding', 'in_house', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'foil', 'outsourced', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'die_cutting', 'unknown', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000017', 'offset_sheetfed', 'in_house', 'editor_verified', null, '2026-09-10');
