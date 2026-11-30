-- Geo-expansion ticket 04 (migration 0052, ADR-0012 §5, D-084 §5): the loader role writes places, coverage_areas and
-- its own sources rows, reads the country rules, has nothing on place_names, never rewrites a slug, a country or a
-- source id, never deletes a referenced place and holds no owner right. Everything runs in one transaction that is
-- rolled back.
begin;
-- The checks switch roles. On Neon the migration owner is not a superuser, so it takes membership for this
-- transaction only (rolled back).
grant gazetteer_loader to current_user;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
grant execute on all functions in schema extensions to gazetteer_loader;
select plan(24);

select ok(not has_table_privilege('gazetteer_loader', 'public.place_names', 'SELECT,INSERT,UPDATE,DELETE'),
  'the loader has no right on place_names (its triggers run as place_indexer)');
select ok(not has_table_privilege('gazetteer_loader', 'public.shops', 'SELECT,INSERT,UPDATE,DELETE')
          and not has_any_column_privilege('gazetteer_loader', 'public.countries', 'UPDATE')
          and not has_any_column_privilege('gazetteer_loader', 'public.coverage_areas', 'UPDATE'),
  'the loader reads and writes no shop, writes no country rule and replaces no polygon');
select is_empty($$
  select a.attname from pg_attribute a
  where a.attrelid = 'public.places'::regclass and a.attname in ('id', 'slug', 'country', 'source_ref', 'source_id')
    and has_column_privilege('gazetteer_loader', 'public.places', a.attname, 'UPDATE') $$,
  'the loader never rewrites a place''s id, slug, country, source or source id: URLs stay, places stay where they are');
select throws_ok($$
  insert into public.sources (source_type, name, license, attribution, acquisition_method)
  values ('other', 'Tap owner', 'CC BY 4.0', 'Tap', 'gazetteer loader') $$,
  '23514', 'The acquisition method "gazetteer loader" is reserved for the gazetteer loader.',
  'no other writer, the migration owner included, may mark a source as the loader''s');
select is_empty($$
  select c.relname from pg_class c where c.relowner = 'gazetteer_loader'::regrole
  union all select p.proname from pg_proc p where p.proowner = 'gazetteer_loader'::regrole $$,
  'the loader owns nothing, so it holds no owner privilege');

-- The two `for all` policies check new rows as they filter old ones: the loader's mark, inline.
select is_empty($$
  select policyname from pg_policies
  where policyname in ('loader keeps its own sources', 'loader writes places of its own sources')
    and (with_check is distinct from qual or with_check not like '%acquisition_method = ''gazetteer loader''::text%') $$,
  'the loader''s two for-all policies check new rows by the same inline mark as they read old ones');
select is((select count(*) from pg_policies
           where policyname in ('loader keeps its own sources', 'loader writes places of its own sources')),
  2::bigint, 'both for-all policies exist');
-- An import's security definer functions run as catalogue_importer: the mark trigger refuses that writer too.
grant catalogue_importer to current_user;
grant usage on schema extensions to catalogue_importer; -- pgTAP's functions, rolled back with everything else
grant execute on all functions in schema extensions to catalogue_importer;
set local role catalogue_importer;
select throws_ok($$
  insert into public.sources (source_type, name, license, attribution, acquisition_method)
  values ('other', 'Tap import', 'CC BY 4.0', 'Tap', 'gazetteer loader') $$,
  '23514', 'The acquisition method "gazetteer loader" is reserved for the gazetteer loader.',
  'an import (its functions run as catalogue_importer) cannot mark a source as the loader''s');
reset role;

create temporary table tap_ids (name text primary key, id uuid);
create temporary table tap_counts (name text primary key, n bigint);
grant all on tap_ids, tap_counts to gazetteer_loader;
set local role gazetteer_loader;
select lives_ok($$
  with s as (
    insert into public.sources (source_type, name, origin_url, license, attribution, version, acquisition_method)
    values ('other', 'Tap gazetteer', 'https://example.org/', 'CC BY 4.0', 'Tap', 'tap-1', 'gazetteer loader')
    returning id)
  insert into tap_ids select 'source', id from s $$,
  'the loader records its own source');
select throws_ok($$
  insert into public.sources (source_type, name, license, attribution, acquisition_method)
  values ('other', 'Tap other', 'CC BY 4.0', 'Tap', 'manual') $$,
  '42501', null, 'the loader records no source that is not its own');
select is_empty($$ select id from public.sources where acquisition_method is distinct from 'gazetteer loader' $$,
  'the loader sees no other source');
select lives_ok($$
  insert into public.places (slug, country, source_ref, name_en, name_nl, municipality, postal_codes, reference_point,
                             land_area_km2, source_id)
  values ('tap-loaded', 'BE', '990001', 'Taploaded', 'Taploaded', 'Taploaded', '{9999}', 'SRID=4326;POINT(4 51)', 1,
          (select id from tap_ids where name = 'source')) $$,
  'the loader inserts a place of its own source; its postal codes pass the country''s rule as the loader reads it');
select throws_ok($$
  insert into public.places (slug, country, name_en, name_nl, municipality, reference_point, land_area_km2, source_id)
  values ('tap-fixture', 'BE', 'Tapfixture', 'Tapfixture', 'Tapfixture', 'SRID=4326;POINT(4 51)', 1,
          'b0000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'the loader inserts no place of another source (the fixture gazetteer)');
with u as (update public.places set name_en = 'Tap' where slug = 'ghent' returning 1)
insert into tap_counts select 'fixture place', count(*) from u;
select is((select n from tap_counts where name = 'fixture place'), 0::bigint,
  'the loader changes no place of another source');
select throws_ok($$ update public.places set slug = 'tap-renamed' where slug = 'tap-loaded' $$, '42501', null,
  'the loader never writes a slug, even of its own places');
select throws_ok($$ update public.places set source_id = 'b0000000-0000-4000-8000-000000000002'
                   where slug = 'tap-loaded' $$, '42501', null,
  'the loader cannot move its own place to another source');
select lives_ok($$ update public.sources set version = 'tap-2' where name = 'Tap gazetteer' $$,
  'the loader updates its own source''s version');
select throws_ok($$ delete from public.sources where name = 'Tap gazetteer' $$, '23503', null,
  'the loader cannot delete its own source while a place uses it');
select throws_ok($$
  insert into public.places (slug, country, source_ref, name_en, name_nl, municipality, postal_codes, reference_point,
                             land_area_km2, source_id)
  values ('tap-bad-code', 'BE', '990002', 'Tapbad', 'Tapbad', 'Tapbad', '{99999}', 'SRID=4326;POINT(4 51)', 1,
          (select id from tap_ids where name = 'source')) $$,
  '23514', 'Postal code 99999 does not fit Belgium (BE).',
  'a code the country''s rule refuses fails the write (places_postal_codes_rule, as the loader)');
select lives_ok($$
  insert into public.coverage_areas (country, boundary, source_id)
  values ('LU', 'SRID=4326;POLYGON((5.7 49.4, 6.5 49.4, 6.5 50.2, 5.7 50.2, 5.7 49.4))',
          (select id from tap_ids where name = 'source')) $$,
  'the loader adds a polygon from its own source for a country without one');
with d as (delete from public.coverage_areas where country = 'BE' returning 1)
insert into tap_counts select 'polygon', count(*) from d;
select is((select n from tap_counts where name = 'polygon'), 0::bigint,
  'the loader deletes no polygon of another source (Belgium''s, migration 0002)');
select throws_ok($$ update public.countries set publication = 'public' where code = 'BE' $$, '42501', null,
  'the loader reads the country rules and changes none');
reset role;

insert into public.shops (slug, name, place_id, location_precision, is_demo)
values ('tap-loader-shop', 'Demo Tap', (select id from public.places where slug = 'tap-loaded'), 'city', true);
set local role gazetteer_loader;
select throws_ok($$ delete from public.places where slug = 'tap-loaded' $$, '23503', null,
  'the loader cannot delete a place a shop references');
reset role;
delete from public.shops where slug = 'tap-loader-shop';
set local role gazetteer_loader;
select lives_ok($$ delete from public.places where slug = 'tap-loaded' $$,
  'the loader deletes a place of its own source that nothing references (a load''s rollback)');
reset role;

select * from finish();
rollback;
