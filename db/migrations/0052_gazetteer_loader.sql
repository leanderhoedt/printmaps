-- Geo-expansion ticket 04 (ADR-0012 §3, §5; D-084 §3, §5 "Loader requirements"; FR-054.1, FR-054.5): the dedicated,
-- least-privileged loader role of `pnpm gazetteer` (scripts/gazetteer/load.ts, docs/GAZETTEER.md "Update procedure").
--
-- * gazetteer_loader (login, no password here: `pnpm db:env` sets the local one and `pnpm db:passwords` a hosted one,
--   from DATABASE_URL_LOADER, only for an approved load; no BYPASSRLS, no CREATE, member of no role). It never owns an
--   object and gets no owner privilege, so CI and a production load never hold the owner's rights.
-- * Its own sources rows are those with acquisition_method 'gazetteer loader': it sees, inserts and deletes only those
--   (delete: the rollback of a load; a row a place or polygon references cannot go, the foreign keys refuse it).
-- * places: reads every place (slugs are global, newPlaceSlug); inserts, updates and deletes only a place of its own
--   sources (the policies' subquery reads sources through its own policy). It never writes id, slug, country or
--   source_ref, so a reload keeps every slug and URL and never moves a place to another country. Delete is the
--   rollback of a place the load inserted; a place a shop, nomination or other row references cannot be deleted (the
--   foreign keys, checked as the owner).
-- * coverage_areas: reads every polygon (the border measurement); inserts a polygon for a country that has none, from
--   its own source, and deletes such a polygon on rollback. It never replaces an existing polygon.
-- * countries: reads the rules, as the postal trigger (places_postal_codes_rule, 0051) runs as the writer, and executes
--   postal_fits. Nothing on place_names: its triggers run as place_indexer (0050).
-- * PostGIS (schema extensions) for the reference points, the polygons and the border measurement.
--
-- Rollback, in a new migration: drop the six policies below; revoke the grants below; drop role gazetteer_loader once
-- no database of the cluster has 0052 (roles are cluster-wide). Rows it loaded stay (each load has its own rollback,
-- `pnpm gazetteer rollback`).

do $$
begin
  if not exists (select from pg_roles where rolname = 'gazetteer_loader') then
    create role gazetteer_loader login noinherit;
  end if;
end
$$;

grant usage on schema extensions to gazetteer_loader;

create policy "loader keeps its own sources" on public.sources for all to gazetteer_loader
  using (acquisition_method = 'gazetteer loader') with check (acquisition_method = 'gazetteer loader');
grant select (id, source_type, name, origin_url, license, attribution, version, captured_at, acquisition_method),
  insert (source_type, name, origin_url, license, attribution, version, captured_at, acquisition_method),
  delete on public.sources to gazetteer_loader;

create policy "loader reads places" on public.places for select to gazetteer_loader using (true);
create policy "loader writes places of its own sources" on public.places for all to gazetteer_loader
  using (source_id in (select id from public.sources)) with check (source_id in (select id from public.sources));
grant select, delete on public.places to gazetteer_loader;
grant insert (name_en, name_nl, name_fr, name_de, official_names, aliases, municipality, region, region_code, province,
              postal_codes, population, reference_point, land_area_km2, source_id, slug, country, source_ref),
  update (name_en, name_nl, name_fr, name_de, official_names, aliases, municipality, region, region_code, province,
          postal_codes, population, reference_point, land_area_km2, source_id)
  on public.places to gazetteer_loader;

create policy "loader reads coverage" on public.coverage_areas for select to gazetteer_loader using (true);
create policy "loader adds coverage from its own sources" on public.coverage_areas for all to gazetteer_loader
  using (source_id in (select id from public.sources)) with check (source_id in (select id from public.sources));
grant select (country, boundary, source_id), insert (country, boundary, source_id), delete
  on public.coverage_areas to gazetteer_loader;

create policy "loader reads country rules" on public.countries for select to gazetteer_loader using (true);
grant select on public.countries to gazetteer_loader;
grant execute on function public.postal_fits(text, public.countries) to gazetteer_loader;
