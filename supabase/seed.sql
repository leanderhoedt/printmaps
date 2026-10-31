-- Labelled synthetic demo data (TEST-SEAMS §2). The taxonomy rows below only satisfy the capability foreign keys:
-- `pnpm content:sync` (run by `pnpm db:reset`) replaces them with content/taxonomy (ticket 03).
-- Every shop is `is_demo`, named "Demo …", with a `.example` website.
-- Never real businesses. Ticket 06 replaces this with the full fixture set D01–D22.

insert into public.sources (id, source_type, name, license, attribution) values
  ('b0000000-0000-4000-8000-000000000001', 'other', 'Demo fixtures', 'Synthetic test data (no licence needed)', 'Print Shop Atlas demo fixtures');

-- Ghent: fixture reference point and land area (TEST-SEAMS §2: 156 km²); production uses the licensed gazetteer (05).
insert into public.places (id, slug, country, name_en, postal_codes, reference_point, land_area_km2, source_id) values
  ('a0000000-0000-4000-8000-000000000001', 'ghent', 'BE', 'Ghent', '{9000,9030,9031,9032,9040,9041,9042,9050,9051,9052}',
   extensions.st_point(3.7250, 51.0540, 4326)::extensions.geography, 156, 'b0000000-0000-4000-8000-000000000001');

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
