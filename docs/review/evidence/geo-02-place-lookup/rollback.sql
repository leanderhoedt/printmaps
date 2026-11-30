-- Rollback of migration 0050_place_lookup.sql (geo-expansion ticket 02), as a new migration would run it. Dry-run in a
-- rolled-back transaction on a scratch database (atlas_geo02, 2026-11-30). No row of places is written by 0050 or by
-- this rollback. The app must first be back on a build that reads places without lookup_places (lib/gazetteer.ts
-- readGazetteer, before this lane).
begin;
drop function public.lookup_places(text[], text[], text);
drop trigger places_names_insert on public.places;
drop trigger places_names_update on public.places;
drop function public.place_names_sync();
drop table public.place_names;
drop function public.place_keys(public.places);
drop function public.place_key(text);
drop index public.places_postal_codes;
-- Roles are cluster-wide: drop place_indexer (NOLOGIN, no right left once the table is gone) only when no other
-- database of the cluster still has 0050, as the baseline creates roles only when missing.
do $$ begin
  if not exists (select from pg_shdepend d join pg_roles r on r.oid = d.refobjid
                 where r.rolname = 'place_indexer' and d.dbid <> (select oid from pg_database
                                                                  where datname = current_database())) then
    drop role place_indexer;
  end if;
end $$;
rollback;
