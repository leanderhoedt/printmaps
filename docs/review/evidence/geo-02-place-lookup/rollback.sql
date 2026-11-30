-- Rollback of migration 0050_place_lookup.sql (geo-expansion ticket 02), as a new migration would run it. Dry-run in a
-- rolled-back transaction; run 2026-11-30 on the scratch databases (atlas_geo02, then the migration applied again).
-- No row of places is written by 0050 or by this rollback. The app must first be back on a build that reads places
-- without lookup_places (lib/gazetteer.ts readGazetteer, before this lane).
begin;
drop function public.lookup_places(text[], text);
drop trigger places_names_insert on public.places;
drop trigger places_names_update on public.places;
drop function public.place_names_sync();
drop table public.place_names;
drop function public.place_key(text);
drop index public.places_postal_codes;
rollback;
