-- The synthetic staging test data (STAGING-CONFIG §7; owner 2026-11-28, D-082). Loaded only by
-- `pnpm db:seed --staging-test-on <host>`, which refuses any other host. A shop needs a place, and a capability filter
-- needs an active term; a staging database has neither (the gazetteer is D-009, the five real terms await approval).
-- Everything here is labelled "(staging test)": three test places in Belgium, at approximate points and with made-up
-- names and postal codes (0901–0903: no Belgian code starts with 0; a shop's code must be one of its place's), and
-- three test terms. No accounts, no shops, nothing from content/taxonomy and no approval of a real term.
-- `pnpm data:guard` lists all of it, so a database that holds it fails the check unless it is the named staging host.
-- Each insert is idempotent: a second run changes nothing. Remove it by resetting the staging branch.
insert into public.sources (id, source_type, name, license, attribution) values
  ('e0000000-0000-4000-8000-000000000001', 'other', 'Staging test data',
   'Synthetic test data (no licence needed)', 'Synthetic staging test data, not real places or capabilities')
on conflict (id) do nothing;

insert into public.places (id, slug, country, region, province, municipality, name_en, name_nl, name_fr, name_de,
                           aliases, postal_codes, reference_point, land_area_km2, source_id) values
  ('e0000000-0000-4000-8000-0000000000a1', 'staging-test-town-a', 'BE', 'Flemish Region', 'East Flanders',
   'Staging Test Town A (staging test)', 'Staging Test Town A (staging test)', 'Testgemeente A (staging test)', null,
   null, '{}', '{0901}', extensions.st_point(3.9000, 51.0000, 4326)::extensions.geography, 40,
   'e0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-0000000000a2', 'staging-test-town-b', 'BE', 'Brussels-Capital Region', null,
   'Staging Test Town B (staging test)', 'Staging Test Town B (staging test)', 'Testgemeente B (staging test)',
   'Commune test B (staging test)', null, '{}', '{0902}',
   extensions.st_point(4.3700, 50.8400, 4326)::extensions.geography, 20, 'e0000000-0000-4000-8000-000000000001'),
  ('e0000000-0000-4000-8000-0000000000a3', 'staging-test-town-c', 'BE', 'Walloon Region', 'Namur',
   'Staging Test Town C (staging test)', 'Staging Test Town C (staging test)', null, 'Commune test C (staging test)',
   null, '{}', '{0903}', extensions.st_point(4.8500, 50.4600, 4326)::extensions.geography, 60,
   'e0000000-0000-4000-8000-000000000001')
on conflict (id) do nothing;

insert into public.taxonomy_terms (id, kind, label, sort, active, definition) values
  ('staging_test_capability_a', 'process', 'Test capability A (staging test)', 900, true,
   'Synthetic staging term, not a real capability.'),
  ('staging_test_capability_b', 'process', 'Test capability B (staging test)', 901, true,
   'Synthetic staging term, not a real capability.'),
  ('staging_test_finishing_c', 'finishing', 'Test finishing C (staging test)', 902, true,
   'Synthetic staging term, not a real finishing.')
on conflict (id) do nothing;
