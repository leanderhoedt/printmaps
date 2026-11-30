-- Labelled synthetic demo data (TEST-SEAMS §2, ticket 06): shops D01–D22 with fixed UUIDs and coordinates. Local only:
-- `pnpm db:reset` loads it after the migrations (scripts/db.ts), never on a hosted database (docs/GAZETTEER.md).
-- The taxonomy rows below only satisfy the capability foreign keys: `pnpm content:sync` (run by `pnpm db:reset`)
-- replaces them with content/taxonomy (ticket 03). Every shop is `is_demo`, named "Demo …", with a `.example` website;
-- never a real business (tests/unit/seed-lint.test.ts). The fixture accounts, roles and memberships are at the end
-- (ticket 10). Claims, media, imports and submissions arrive with their tickets (TEST-SEAMS §2: D23, D24, N-DUP, C-XSS).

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
  -- Its region is its province (GeoNames' admin1, as the gazetteer loader writes Dutch places; ticket 04).
  ('a0000000-0000-4000-8000-000000000005', 'rotterdam', 'NL', 'South Holland', null, 'Rotterdam', 'Rotterdam',
   'Rotterdam', null, null, '{}', '{3011,3012,3013,3014,3015,3016}',
   extensions.st_point(4.4792, 51.9225, 4326)::extensions.geography, 208.8, 'b0000000-0000-4000-8000-000000000002');

insert into public.taxonomy_terms (id, kind, label, sort, active) values
  ('binding', 'finishing', 'binding', 0, false),
  ('die_cutting', 'finishing', 'die_cutting', 0, false),
  ('digital', 'process', 'digital', 0, false),
  ('dtf', 'process', 'dtf', 0, false),
  ('emboss_deboss', 'finishing', 'emboss_deboss', 0, false),
  ('flexography', 'process', 'flexography', 0, false),
  ('foil', 'finishing', 'foil', 0, false),
  ('large_format', 'process', 'large_format', 0, false),
  ('letterpress', 'process', 'letterpress', 0, false),
  ('offset_sheetfed', 'process', 'offset_sheetfed', 0, false),
  ('risograph', 'process', 'risograph', 0, false),
  ('screen_print', 'process', 'screen_print', 0, false),
  ('trade', 'client_type', 'trade', 0, false),
  ('uv_print', 'process', 'uv_print', 0, false);

-- Ghent points: from the Ghent reference point the exact-shop order is D01 < D07 < D09 < D03, all within 2.5 km
-- (TEST-SEAMS S1). D10 and D14 are city level (private points, D-028); D18 and D19 share a point; D21 is 80 m from D01;
-- D22 is in the Netherlands, so it has no point (NL is not a coverage country), and has D01's name: only the country
-- tells them apart (TEST-SEAMS §2, ticket 37). Labelled demo positions, not addresses.
insert into public.shops (id, slug, name, place_id, postal_code, location, location_precision, website, listing_status,
                          claim_status, claimed_at, last_checked_at, last_owner_update_at, is_demo) values
  ('d0000000-0000-4000-8000-000000000001', 'demo-print-house-01', 'Demo Print House 01', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73100, 51.05550, 4326)::extensions.geography, 'exact', 'https://demo-print-house-01.example', 'published', 'approved', '2026-08-14', '2026-09-03', '2026-10-12', true),
  ('d0000000-0000-4000-8000-000000000002', 'demo-riso-studio-02', 'Demo Riso Studio 02', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.72000, 51.05800, 4326)::extensions.geography, 'exact', 'https://demo-riso-studio-02.example', 'published', 'approved', '2026-08-20', null, '2026-10-01', true),
  ('d0000000-0000-4000-8000-000000000003', 'demo-offset-works-03', 'Demo Offset Works 03', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.75200, 51.06400, 4326)::extensions.geography, 'exact', 'https://demo-offset-works-03.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000004', 'demo-large-format-04', 'Demo Large Format 04', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.74000, 51.04800, 4326)::extensions.geography, 'exact', 'https://demo-large-format-04.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000005', 'demo-letterpress-05', 'Demo Letterpress 05', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.71800, 51.06100, 4326)::extensions.geography, 'exact', 'https://demo-letterpress-05.example', 'published', 'approved', '2026-07-30', '2026-09-10', '2026-10-05', true),
  ('d0000000-0000-4000-8000-000000000006', 'demo-packaging-06', 'Demo Packaging 06', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.76000, 51.04000, 4326)::extensions.geography, 'exact', 'https://demo-packaging-06.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000007', 'demo-copy-shop-07', 'Demo Copy Shop 07', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73500, 51.05900, 4326)::extensions.geography, 'exact', 'https://demo-copy-shop-07.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000008', 'demo-screen-print-08', 'Demo Screen Print 08', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.70500, 51.05600, 4326)::extensions.geography, 'exact', 'https://demo-screen-print-08.example', 'published', 'approved', '2026-09-02', null, '2026-10-08', true),
  ('d0000000-0000-4000-8000-000000000009', 'demo-print-hub-09', 'Demo Print Hub 09', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.71200, 51.04500, 4326)::extensions.geography, 'exact', 'https://demo-print-hub-09.example', 'published', 'approved', '2026-09-15', null, '2026-10-10', true),
  ('d0000000-0000-4000-8000-000000000010', 'demo-quick-print-10', 'Demo Quick Print 10', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.72600, 51.05000, 4326)::extensions.geography, 'city', 'https://demo-quick-print-10.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000011', 'demo-imprimerie-11', 'Demo Imprimerie 11', 'a0000000-0000-4000-8000-000000000004', '4000', extensions.st_point(5.57000, 50.64300, 4326)::extensions.geography, 'exact', 'https://demo-imprimerie-11.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000012', 'demo-drukkerij-12', 'Demo Drukkerij 12', 'a0000000-0000-4000-8000-000000000002', '2000', extensions.st_point(4.40200, 51.22000, 4326)::extensions.geography, 'exact', 'https://demo-drukkerij-12.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000013', 'demo-brussels-print-13', 'Demo Brussels Print 13', 'a0000000-0000-4000-8000-000000000003', '1000', extensions.st_point(4.35500, 50.84600, 4326)::extensions.geography, 'exact', 'https://demo-brussels-print-13.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000014', 'demo-home-studio-14', 'Demo Home Studio 14', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73000, 51.05200, 4326)::extensions.geography, 'city', 'https://demo-home-studio-14.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000015', 'demo-suppressed-15', 'Demo Suppressed 15', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.72900, 51.05450, 4326)::extensions.geography, 'exact', 'https://demo-suppressed-15.example', 'suppressed', 'unclaimed', null, '2026-09-12', null, true),
  ('d0000000-0000-4000-8000-000000000016', 'demo-archived-16', 'Demo Archived 16', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73300, 51.05300, 4326)::extensions.geography, 'exact', 'https://demo-archived-16.example', 'archived', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000017', 'demo-draft-17', 'Demo Draft 17', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.71800, 51.04800, 4326)::extensions.geography, 'exact', 'https://demo-draft-17.example', 'draft', 'unclaimed', null, '2026-09-10', null, true),
  ('d0000000-0000-4000-8000-000000000018', 'demo-twin-18', 'Demo Twin 18', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.72700, 51.06000, 4326)::extensions.geography, 'exact', 'https://demo-twin-18.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000019', 'demo-twin-19', 'Demo Twin 19', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.72700, 51.06000, 4326)::extensions.geography, 'exact', 'https://demo-twin-19.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000020', 'demo-merged-20', 'Demo Merged 20', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73150, 51.05560, 4326)::extensions.geography, 'exact', 'https://demo-merged-20.example', 'archived', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000021', 'demo-proximity-21', 'Demo Proximity 21', 'a0000000-0000-4000-8000-000000000001', '9000', extensions.st_point(3.73100, 51.05622, 4326)::extensions.geography, 'exact', 'https://demo-proximity-21.example', 'published', 'unclaimed', null, null, null, true),
  ('d0000000-0000-4000-8000-000000000022', 'demo-print-house-01-nl', 'Demo Print House 01', 'a0000000-0000-4000-8000-000000000005', '3011 AB', null, 'city', 'https://demo-print-house-01-nl.example', 'draft', 'unclaimed', null, null, null, true);
-- D11's alias, for accent folding in text search (TEST-SEAMS §2, ticket 12).
update public.shops set aliases = '{Démo Imprimerie}' where id = 'd0000000-0000-4000-8000-000000000011';

-- Contact details are public only with a recorded permission and source (ticket 09, docs/03): D01 has both and shows
-- them; D07 has an email but no permission, so it shows "Not public", like every other fixture. Reserved example
-- domain, an obviously unassigned number.
update public.shops set public_email = 'hello@demo-print-house-01.example', public_phone = '+32 000 00 00 01',
  contact_permission_on = '2026-08-14', contact_source = 'self_report'
where id = 'd0000000-0000-4000-8000-000000000001';
update public.shops set public_email = 'orders@demo-copy-shop-07.example'
where id = 'd0000000-0000-4000-8000-000000000007'; -- no recorded permission: the profile shows "Not public"

insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, source_id, confirmed_at) values
  ('d0000000-0000-4000-8000-000000000001', 'offset_sheetfed', 'in_house', 'editor_verified', null, '2026-09-03'),
  ('d0000000-0000-4000-8000-000000000001', 'digital', 'in_house', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'binding', 'in_house', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'foil', 'outsourced', 'owner_declared', null, '2026-10-12'),
  ('d0000000-0000-4000-8000-000000000001', 'die_cutting', 'unknown', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000002', 'risograph', 'in_house', 'owner_declared', null, '2026-10-01'),
  ('d0000000-0000-4000-8000-000000000002', 'screen_print', 'in_house', 'owner_declared', null, '2026-10-01'),
  ('d0000000-0000-4000-8000-000000000003', 'offset_sheetfed', 'outsourced', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000004', 'large_format', 'in_house', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000004', 'uv_print', 'unknown', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000005', 'letterpress', 'in_house', 'editor_verified', null, '2026-09-10'),
  ('d0000000-0000-4000-8000-000000000005', 'foil', 'in_house', 'owner_declared', null, '2026-10-05'),
  ('d0000000-0000-4000-8000-000000000005', 'emboss_deboss', 'in_house', 'owner_declared', null, '2026-10-05'),
  ('d0000000-0000-4000-8000-000000000006', 'flexography', 'in_house', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000007', 'digital', 'in_house', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000008', 'screen_print', 'in_house', 'owner_declared', null, '2026-10-08'),
  ('d0000000-0000-4000-8000-000000000008', 'dtf', 'outsourced', 'owner_declared', null, '2026-10-08'),
  ('d0000000-0000-4000-8000-000000000009', 'digital', 'in_house', 'owner_declared', null, '2026-10-10'),
  ('d0000000-0000-4000-8000-000000000009', 'large_format', 'outsourced', 'owner_declared', null, '2026-10-10'),
  ('d0000000-0000-4000-8000-000000000010', 'digital', 'unknown', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000012', 'screen_print', 'in_house', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000015', 'offset_sheetfed', 'in_house', 'editor_verified', null, '2026-09-12'),
  ('d0000000-0000-4000-8000-000000000017', 'offset_sheetfed', 'in_house', 'editor_verified', null, '2026-09-10'),
  -- Ticket 62: the client type `trade` (who a shop accepts work from, not a capability), reported by D09's owner and
  -- imported for D03. Its provision is never shown or read; `unknown` says nothing about who does the work.
  ('d0000000-0000-4000-8000-000000000003', 'trade', 'unknown', 'imported', 'b0000000-0000-4000-8000-000000000001', '2026-08-01'),
  ('d0000000-0000-4000-8000-000000000009', 'trade', 'unknown', 'owner_declared', null, '2026-10-10');

-- Fixture accounts (TEST-SEAMS §2, tickets 10 and 83): admin, editor, the owners of D01 and D05, and a stranger with
-- nothing. Better Auth users (schema auth) with verified addresses under the reserved `.test` domain; no passwords and no
-- accounts rows (sign-in is by one-time link only, D-037). U-ADMIN's TOTP fixture is added by the seed step of ticket 84,
-- because its secret is encrypted with the environment's MFA_ENCRYPTION_KEY.
insert into auth."user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
select id::uuid, '', email, true, '2026-08-01', '2026-08-01'
from (values ('c0000000-0000-4000-8000-000000000001', 'u-admin@fixtures.example.test'),
             ('c0000000-0000-4000-8000-000000000002', 'u-editor@fixtures.example.test'),
             ('c0000000-0000-4000-8000-000000000003', 'u-owner1@fixtures.example.test'),
             ('c0000000-0000-4000-8000-000000000004', 'u-owner2@fixtures.example.test'),
             ('c0000000-0000-4000-8000-000000000005', 'u-stranger@fixtures.example.test')) as u(id, email);

select set_config('app.actor', 'seed', false);
insert into public.role_assignments (user_id, role, granted_by) values
  ('c0000000-0000-4000-8000-000000000001', 'admin', 'seed'),
  ('c0000000-0000-4000-8000-000000000002', 'editor', 'seed');
insert into public.shop_memberships (shop_id, user_id, granted_by) values
  ('d0000000-0000-4000-8000-000000000001', 'c0000000-0000-4000-8000-000000000003', 'seed'),
  ('d0000000-0000-4000-8000-000000000005', 'c0000000-0000-4000-8000-000000000004', 'seed');

-- Ticket 31 (FR-019, TEST-SEAMS S6): D16 and D20 were published once, then archived (the first publish gives a
-- catalogue number, which is how the slug resolver knows); D20 is a duplicate merged into D01. Past slugs: D01's
-- before a rename (a 308 to D01), and D15's and D16's (a 404 and a 410, their listings' own answers). One transaction:
-- D16 and D20 are never visible as published.
begin;
update public.shops set listing_status = 'published'
where id in ('d0000000-0000-4000-8000-000000000016', 'd0000000-0000-4000-8000-000000000020');
update public.shops set listing_status = 'archived', archived_at = now()
where id in ('d0000000-0000-4000-8000-000000000016', 'd0000000-0000-4000-8000-000000000020');
update public.shops set merged_into = 'd0000000-0000-4000-8000-000000000001'
where id = 'd0000000-0000-4000-8000-000000000020';
insert into public.shop_slugs (slug, shop_id) values
  ('demo-print-house-one', 'd0000000-0000-4000-8000-000000000001'),
  ('demo-suppressed-old-15', 'd0000000-0000-4000-8000-000000000015'),
  ('demo-archived-old-16', 'd0000000-0000-4000-8000-000000000016');
commit;

-- Ticket 51: the fixtures' editor checks, with their (fixture) evidence and what each replaced, so they can be withdrawn
-- like any check.
insert into public.capability_checks (shop_id, term_id, evidence_url, checked_by, checked_at, previous_level,
                                      previous_confirmed_at)
select c.shop_id, c.term_id, 'https://' || s.slug || '.example/evidence', 'c0000000-0000-4000-8000-000000000002',
       c.confirmed_at, 'owner_declared', c.confirmed_at
from public.shop_capabilities c join public.shops s on s.id = c.shop_id
where c.evidence_level = 'editor_verified';

