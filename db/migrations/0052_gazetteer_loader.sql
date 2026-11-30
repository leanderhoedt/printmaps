-- Geo-expansion ticket 04 (ADR-0012 §3, §5; D-084 §3, §5 "Loader requirements"; FR-054.1, FR-054.5): the dedicated,
-- least-privileged loader role of `pnpm gazetteer` (scripts/gazetteer/load.ts, docs/GAZETTEER.md "Update procedure").
--
-- * gazetteer_loader (login, no password here: `pnpm db:env` sets the local one; on a hosted database only `pnpm
--   db:passwords --loader`, for a load the owner approved, from DATABASE_URL_LOADER; no BYPASSRLS, no CREATE, member of
--   no role). It never owns an object and gets no owner privilege, so CI and a production load never hold the owner's
--   rights.
-- * Its own sources rows carry acquisition_method 'gazetteer loader' (LOADER_MARK, lib/gazetteer-source.ts). The mark
--   is reserved: the trigger sources_loader_mark refuses it from any other writer (an import's staff-supplied
--   acquisition included), so no other row can pass for the loader's. The loader sees, inserts, updates (licence,
--   attribution, origin, version, date) and deletes only its own rows; a row a place or polygon references cannot be
--   deleted (the foreign keys refuse it).
-- * places: reads every place (slugs are global, newPlaceSlug); inserts, updates and deletes only a place whose source
--   is one of its own, and cannot move a place to another source. It never writes id, slug, country or source_ref, so
--   a reload keeps every slug and URL and never moves a place to another country. Delete is the rollback of a place a
--   load inserted; a place a shop, nomination or other row references cannot be deleted (the foreign keys, checked as
--   the owner).
-- * coverage_areas: reads every polygon (the border measurement); inserts a polygon from its own source (the loader
--   adds one only for a country without one) and deletes only its own (a rollback). No update: it cannot change any
--   polygon, and cannot remove one it did not add.
-- * countries: reads the rules, as the postal trigger (places_postal_codes_rule, 0051) runs as the writer, and executes
--   postal_fits. Nothing on place_names: its triggers run as place_indexer (0050).
-- * PostGIS (schema extensions) for the reference points, the polygons and the border measurement.
--
-- Rollback, in a new migration: drop the trigger sources_loader_mark and its function, the seven policies below;
-- revoke the grants below; drop role gazetteer_loader once no database of the cluster has 0052 (roles are
-- cluster-wide). Rows it loaded stay (each load has its own rollback, `pnpm gazetteer rollback`).

do $$
begin
  if not exists (select from pg_roles where rolname = 'gazetteer_loader') then
    create role gazetteer_loader login noinherit;
  end if;
end
$$;

grant usage on schema extensions to gazetteer_loader;

-- The mark belongs to the loader: any other writer (the migration owner, an import's security definer function) is
-- refused, so a staff-supplied acquisition can never make a row the loader's.
create function public.check_sources_loader_mark() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.acquisition_method = 'gazetteer loader' and current_user <> 'gazetteer_loader' then
    raise exception 'The acquisition method "gazetteer loader" is reserved for the gazetteer loader.'
      using errcode = 'check_violation', hint = 'Describe how the data was obtained in other words.';
  end if;
  return new;
end
$$;
create trigger sources_loader_mark before insert or update of acquisition_method on public.sources
  for each row execute function public.check_sources_loader_mark();

create policy "loader keeps its own sources" on public.sources for all to gazetteer_loader
  using (acquisition_method = 'gazetteer loader') with check (acquisition_method = 'gazetteer loader');
grant select (id, source_type, name, origin_url, license, attribution, version, captured_at, acquisition_method,
              allowed_use),
  insert (source_type, name, origin_url, license, attribution, version, captured_at, acquisition_method, allowed_use),
  update (origin_url, license, attribution, version, captured_at),
  delete on public.sources to gazetteer_loader;

create policy "loader reads places" on public.places for select to gazetteer_loader using (true);
create policy "loader writes places of its own sources" on public.places for all to gazetteer_loader
  using (source_id in (select id from public.sources where acquisition_method = 'gazetteer loader'))
  with check (source_id in (select id from public.sources where acquisition_method = 'gazetteer loader'));
grant select, delete on public.places to gazetteer_loader;
grant insert (name_en, name_nl, name_fr, name_de, official_names, aliases, municipality, region, region_code, province,
              postal_codes, population, reference_point, land_area_km2, source_id, slug, country, source_ref),
  update (name_en, name_nl, name_fr, name_de, official_names, aliases, municipality, region, region_code, province,
          postal_codes, population, reference_point, land_area_km2)
  on public.places to gazetteer_loader;

create policy "loader reads coverage" on public.coverage_areas for select to gazetteer_loader using (true);
create policy "loader adds coverage from its own sources" on public.coverage_areas for insert to gazetteer_loader
  with check (source_id in (select id from public.sources where acquisition_method = 'gazetteer loader'));
create policy "loader removes its own coverage" on public.coverage_areas for delete to gazetteer_loader
  using (source_id in (select id from public.sources where acquisition_method = 'gazetteer loader'));
grant select (country, boundary, source_id), insert (country, boundary, source_id), delete
  on public.coverage_areas to gazetteer_loader;

create policy "loader reads country rules" on public.countries for select to gazetteer_loader using (true);
grant select on public.countries to gazetteer_loader;
grant execute on function public.postal_fits(text, public.countries) to gazetteer_loader;
