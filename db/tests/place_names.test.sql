-- Geo-expansion ticket 02 (migration 0050, ADR-0012 §5, ADR-0007 §1): place_names follows places for any writer of
-- places, which needs no right on place_names (the trigger runs as place_indexer); an unchanged place writes nothing;
-- the public role reads place names and writes none. Ticket 03 (migration 0051): official_names give keys, and each key
-- carries the place's population. Everything runs in one transaction that is rolled back.
begin;
-- The checks switch roles. On Neon the migration owner is not a superuser, so it takes membership for this
-- transaction only (rolled back).
grant atlas_public to current_user;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
grant usage on schema extensions to atlas_public;
grant execute on all functions in schema extensions to atlas_public;
select plan(13);

-- A writer with rights on places only, as ticket 04's loader role will be.
create role tap_place_writer nologin;
grant tap_place_writer to current_user;
grant select, insert, update, delete on public.places to tap_place_writer;
create policy "tap writer" on public.places for all to tap_place_writer using (true) with check (true);
-- Ticket 03: a place's postal codes are checked by its country's rule (places_postal_codes_rule), as the writer.
grant select on public.countries to tap_place_writer;
create policy "tap writer reads rules" on public.countries for select to tap_place_writer using (true);
grant execute on function public.postal_fits(text, public.countries) to tap_place_writer;
grant usage on schema extensions to tap_place_writer;
grant execute on all functions in schema extensions to tap_place_writer;
create temporary table tap_keys (key text, place_id uuid, slug text, v xid);
grant all on tap_keys to tap_place_writer;

select ok(not has_table_privilege('tap_place_writer', 'public.place_names', 'SELECT,INSERT,UPDATE,DELETE'),
  'the writer has no right on place_names');

set local role tap_place_writer;
select lives_ok($$
  insert into public.places (slug, country, name_en, name_nl, aliases, municipality, reference_point, land_area_km2,
                             source_id)
  values ('tap-names', 'BE', 'Tapnames', 'Tapnamen', '{Tapalias}', 'Tapnames', 'SRID=4326;POINT(4 51)', 1,
          'b0000000-0000-4000-8000-000000000002') $$,
  'a writer of places inserts a place');
reset role;
insert into tap_keys select key, place_id, slug, xmin from public.place_names
  where place_id = (select id from public.places where slug = 'tap-names');
select bag_eq($$ select key, slug from tap_keys $$,
  $$ values ('tapnames', 'tap-names'), ('tapnamen', 'tap-names'), ('tapalias', 'tap-names') $$,
  'place_names holds the new place''s name, official name and alias');

set local role tap_place_writer;
update public.places set land_area_km2 = 2 where slug = 'tap-names';
reset role;
select is_empty($$ select n.key from public.place_names n join tap_keys t using (key, place_id)
                   where n.xmin <> t.v $$,
  'an update that changes no name rewrites no key');
select is_empty($$ select n.key from public.place_names n join tap_keys t using (key, place_id)
                   where n.xmax <> '0'::xid $$,
  'nor locks one (a reload that changes nothing writes nothing here)');

set local role tap_place_writer;
select lives_ok($$ update public.places set aliases = '{Tapother}', slug = 'tap-names-2' where slug = 'tap-names' $$,
  'a writer of places changes an alias and the slug');
reset role;
select bag_eq($$ select key, slug from public.place_names
                 where place_id = (select id from public.places where slug = 'tap-names-2') $$,
  $$ values ('tapnames', 'tap-names-2'), ('tapnamen', 'tap-names-2'), ('tapother', 'tap-names-2') $$,
  'the old alias is gone, the new one is there, every key carries the new slug');

set local role tap_place_writer;
select lives_ok($$ update public.places set official_names = '{"el": "Τάπνεϊμς"}', population = 1234
                   where slug = 'tap-names-2' $$,
  'a writer of places sets an official name in another language and a population');
reset role;
select bag_eq($$ select key, population from public.place_names
                 where place_id = (select id from public.places where slug = 'tap-names-2') $$,
  $$ values ('tapnames', 1234::bigint), ('tapnamen', 1234), ('tapother', 1234), ('ταπνειμς', 1234) $$,
  'the official name is a key, and every key carries the population');

set local role tap_place_writer;
delete from public.places where slug = 'tap-names-2';
reset role;
select is_empty($$ select key from public.place_names where key like 'tap%' or key like 'ταπ%' $$,
  'a deleted place takes its keys');

-- Ticket 03: a writer that reads countries but sees no row of the place's country is refused, never let through
-- unchecked (the foreign key is checked as the owner).
create role tap_blind_writer nologin;
grant tap_blind_writer to current_user;
grant select, insert on public.places to tap_blind_writer;
create policy "tap blind writer" on public.places for all to tap_blind_writer using (true) with check (true);
grant select on public.countries to tap_blind_writer; -- and no policy: RLS shows it no row
grant usage on schema extensions to tap_blind_writer;
grant execute on all functions in schema extensions to tap_blind_writer;
set local role tap_blind_writer;
select throws_ok($$
  insert into public.places (slug, country, name_en, name_nl, postal_codes, municipality, reference_point,
                             land_area_km2, source_id)
  values ('tap-blind', 'BE', 'Tapblind', 'Tapblind', '{99999}', 'Tapblind', 'SRID=4326;POINT(4 51)', 1,
          'b0000000-0000-4000-8000-000000000002') $$,
  '23503', 'Places in BE need its countries row, readable by the writer.',
  'a writer that cannot see the country''s rules writes no place: the postal rule never fails open');
reset role;

set local role atlas_public;
select isnt_empty($$ select key from public.place_names where key = 'ghent' $$,
  'atlas_public reads place names (the lookup runs as the reader)');
select throws_ok($$ insert into public.place_names (key, place_id, slug)
                    values ('tap', 'a0000000-0000-4000-8000-000000000001', 'ghent') $$, '42501', null,
  'atlas_public writes no place name');
reset role;

select * from finish();
rollback;
