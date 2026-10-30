-- ADR-0007 security review (2026-10-31, docs/review/ADR-0007-SECURITY-REVIEW.md, D-034). The public roles (anon,
-- authenticated) still read listings only through the two projections, and still hold no privilege on the listing
-- tables. The projections stop running as `postgres` (which bypasses RLS): they run as `projection_reader`, a role that
-- can read the allowlisted columns of published rows and nothing else, so a mistake in a view cannot widen what it
-- publishes.
-- Rollback (no data changes): give both views back to postgres (`alter view ... owner to postgres`), drop the two
-- projection_reader policies, restore the three reference-table policies to `anon, authenticated`, revoke everything
-- granted to projection_reader (`revoke all on <the five tables> from projection_reader`, `revoke projection_reader from
-- postgres`), drop the role, then restore Supabase's defaults: `alter default privileges for role postgres in schema public grant all on tables,
-- sequences, functions to anon, authenticated` and `alter default privileges for role postgres grant execute on
-- functions to public`.

-- 1. Deny by default. Tables, views, sequences and functions that later migrations create (as postgres) in public grant
-- nothing to the public roles, and no new function, in any schema, is executable by PUBLIC. Each migration grants what
-- it needs. (Supabase's defaults granted every privilege on every new object; objects created by supabase_admin keep
-- the platform defaults.)
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- 2. Start the public roles from nothing: the defaults had granted INSERT, UPDATE, DELETE and TRUNCATE on both views,
-- and REFERENCES and TRIGGER on every table. Then grant reads only: reference data and the two projections.
revoke all on public.sources, public.places, public.taxonomy_terms, public.shops, public.shop_capabilities,
  public.public_shops, public.public_shop_capabilities from anon, authenticated;
grant select on public.places, public.taxonomy_terms to anon, authenticated;
grant select (id, name, license, attribution) on public.sources to anon, authenticated;
grant select on public.public_shops, public.public_shop_capabilities to anon, authenticated;

-- 3. The projection owner. NOLOGIN, no BYPASSRLS: its own grants and RLS policies are the most any projection can show.
-- The stored point (`location`, D-028) and the timestamps are not granted. Roles are cluster-wide, so the check keeps
-- `supabase db reset` repeatable.
do $$
begin
  if not exists (select from pg_roles where rolname = 'projection_reader') then
    create role projection_reader nologin noinherit;
  end if;
end
$$;
grant projection_reader to postgres; -- lets the migration role own, replace and drop the projections

grant select on public.places, public.taxonomy_terms to projection_reader;
grant select (id, name) on public.sources to projection_reader;
grant select (id, slug, name, place_id, postal_code, location_precision, website, public_email, public_phone,
              description, listing_status, claim_status, claimed_at, last_checked_at, last_owner_update_at, is_demo)
  on public.shops to projection_reader;
grant select (shop_id, term_id, provision, evidence_level, source_id, confirmed_at)
  on public.shop_capabilities to projection_reader;

create policy "projections see published shops" on public.shops for select to projection_reader
  using (listing_status = 'published');
create policy "projections see capabilities of published shops" on public.shop_capabilities for select
  to projection_reader
  using (exists (select 1 from public.shops s where s.id = shop_id and s.listing_status = 'published')
         and exists (select 1 from public.taxonomy_terms t where t.id = term_id and t.active));
alter policy "sources are public attribution" on public.sources to anon, authenticated, projection_reader;
alter policy "places are public" on public.places to anon, authenticated, projection_reader;
alter policy "active taxonomy is public" on public.taxonomy_terms to anon, authenticated, projection_reader;

-- A new owner needs CREATE on the schema at the moment of transfer only.
grant create on schema public to projection_reader;
alter view public.public_shops owner to projection_reader;
alter view public.public_shop_capabilities owner to projection_reader;
revoke create on schema public from projection_reader;
