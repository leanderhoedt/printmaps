-- TEST-SEAMS S4, database part: what the public roles (anon, authenticated) and the projection owner may read and write
-- in `public` (ADR-0007 §2 and its 2026-10-31 amendment). The REST behaviour is tested in
-- tests/integration/public-read-boundary.test.ts. A new grant changes the allowlist below on purpose, in the same lane
-- as its review. Everything here runs in one transaction that is rolled back. Run: `pnpm test:db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity $$,
  'every table in public has row-level security');

-- Owner-rights views are the documented exception to Supabase lint 0010; they must run as a least-privilege owner:
-- projection_reader for the public projections, ranking_reader for the ranking source (ticket 08), which no public
-- role can read.
select is_empty($$
  select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'v'
    and (pg_get_userbyid(c.relowner) <> case c.relname when 'shop_ranking_source' then 'ranking_reader'
                                                       else 'projection_reader' end
         or not coalesce(c.reloptions @> array['security_barrier=true'], false)) $$,
  'every view in public is owned by its least-privilege owner and has security_barrier');

select is(
  (select row(rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb,
              has_schema_privilege('projection_reader', 'public', 'CREATE'))::text
   from pg_roles where rolname = 'projection_reader'),
  '(f,f,f,f,f,f)',
  'projection_reader cannot log in, has no superuser, BYPASSRLS, CREATEROLE or CREATEDB, and cannot create in public');
select is(
  (select row(rolcanlogin, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb,
              has_schema_privilege('ranking_reader', 'public', 'CREATE'))::text
   from pg_roles where rolname = 'ranking_reader'),
  '(f,f,f,f,f,f)',
  'ranking_reader (ticket 08) cannot log in, has no superuser, BYPASSRLS, CREATEROLE or CREATEDB, and cannot create in public');

-- Readable columns per role and relation. The listing tables are not readable by the public roles at all; the
-- projection owner reads their allowlisted columns, never the stored point or the timestamps (D-028).
select results_eq($$
  select r.role, c.relname::text collate "default", string_agg(a.attname, ',' order by a.attname) collate "default"
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
  cross join (values ('anon'), ('authenticated'), ('projection_reader'), ('ranking_reader')) r(role)
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and has_column_privilege(r.role, c.oid, a.attnum, 'SELECT')
  group by 1, 2 order by 1, 2 $$,
  $$
  select r.role, t.relname, t.cols from (values ('anon'), ('authenticated')) r(role) cross join (values
    ('places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,postal_codes,province,'
      'reference_point,region,slug,source_id'),
    ('public_shop_capabilities', 'confirmed_at,evidence_level,kind,label,provision,shop_id,sort,source_name,term_id'),
    ('public_shops', 'catalogue_number,claim_status,claimed_at,country,description,id,is_demo,last_checked_at,'
      'last_owner_update_at,location_precision,name,place_name,place_slug,postal_code,public_email,public_phone,slug,'
      'website'),
    ('sources', 'attribution,id,license,name'),
    ('taxonomy_groups', 'id,kind,label'),
    ('taxonomy_terms', 'active,aliases_fr,aliases_nl,definition,group_id,id,kind,label,sort')
  ) t(relname, cols)
  union all
  -- A signed-in user's own roles, memberships (ticket 10) and registered second factors (ticket 16); RLS keeps them to
  -- the user's own rows.
  select 'authenticated', t.relname, t.cols from (values
    ('role_assignments', 'granted_at,granted_by,role,user_id'),
    ('shop_memberships', 'granted_at,granted_by,shop_id,user_id'),
    ('staff_factors', 'factor_id,registered_at,user_id')
  ) t(relname, cols)
  union all
  select 'projection_reader', t.relname, t.cols from (values
    ('places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,postal_codes,province,'
      'reference_point,region,slug,source_id'),
    ('public_shop_capabilities', 'confirmed_at,evidence_level,kind,label,provision,shop_id,sort,source_name,term_id'),
    ('public_shops', 'catalogue_number,claim_status,claimed_at,country,description,id,is_demo,last_checked_at,'
      'last_owner_update_at,location_precision,name,place_name,place_slug,postal_code,public_email,public_phone,slug,'
      'website'),
    ('shop_capabilities', 'confirmed_at,evidence_level,provision,shop_id,source_id,term_id'),
    ('shops', 'catalogue_number,claim_status,claimed_at,contact_permission_on,contact_source,description,id,is_demo,'
      'last_checked_at,last_owner_update_at,listing_status,location_precision,name,place_id,postal_code,public_email,'
      'public_phone,slug,website'),
    ('sources', 'id,name'),
    ('taxonomy_terms', 'active,aliases_fr,aliases_nl,definition,group_id,id,kind,label,sort')
  ) t(relname, cols)
  union all
  -- The ranking owner (ticket 08): the only role here that reads the stored point, for its own ranking source.
  select 'ranking_reader', t.relname, t.cols from (values
    ('places', 'aliases,country,id,land_area_km2,municipality,name_de,name_en,name_fr,name_nl,postal_codes,province,'
      'reference_point,region,slug,source_id'),
    ('shop_ranking_source', 'id,location_precision,name,place_id,published_point'),
    ('shops', 'id,listing_status,location,location_precision,name,place_id')
  ) t(relname, cols)
  order by 1, 2 $$,
  'each role reads exactly its allowlisted columns');

select is_empty($$
  select r.role, c.relname, p.priv
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  cross join (values ('anon'), ('authenticated'), ('projection_reader'), ('ranking_reader')) r(role)
  cross join (values ('INSERT'), ('UPDATE'), ('REFERENCES')) p(priv)
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and has_any_column_privilege(r.role, c.oid, p.priv)
    and pg_get_userbyid(c.relowner) <> r.role
  union all
  select r.role, c.relname, p.priv
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  cross join (values ('anon'), ('authenticated'), ('projection_reader'), ('ranking_reader')) r(role)
  cross join (values ('DELETE'), ('TRUNCATE'), ('TRIGGER')) p(priv)
  where c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege(r.role, c.oid, p.priv)
    and pg_get_userbyid(c.relowner) <> r.role $$,
  'no write, REFERENCES or TRIGGER privilege in public for the public roles, nor for the projection owner beyond its '
  'own views (which are not updatable, and whose writes would be checked against its privileges on the tables)');

-- Functions (ADR-0007 amendment): the public roles may execute only allowlisted functions in public, and no security
-- definer function belongs to a role that bypasses RLS. Allowlist: search_shops (ticket 08), which returns ids and
-- ranking distances of published listings only.
select results_eq($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
  order by 1 $$,
  $$ values ('search_shops(text,integer)') $$,
  'the public roles may execute only allowlisted functions in public (search_shops)');
select is_empty($$
  select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  join pg_roles r on r.oid = p.proowner
  where n.nspname = 'public' and p.prosecdef and (r.rolbypassrls or r.rolsuper) $$,
  'no security definer function in public belongs to a role that bypasses RLS');

-- Every non-published status, with a capability, must stay out of both projections for both public roles.
insert into public.shops (id, slug, name, place_id, location_precision, listing_status, is_demo)
select ('e0000000-0000-4000-8000-00000000000' || n)::uuid, 'tap-' || s, 'Tap ' || s,
       'a0000000-0000-4000-8000-000000000001', 'exact', s::public.listing_status, true
from unnest(array['draft', 'pending', 'suppressed', 'archived']) with ordinality as u(s, n);
insert into public.shop_capabilities (shop_id, term_id, provision, evidence_level, confirmed_at)
select id, 'digital', 'in_house', 'owner_declared', '2026-10-01' from public.shops where slug like 'tap-%';

set local role anon;
select is_empty($$ select slug from public.public_shops where slug like 'tap-%' $$,
  'anon: no draft, pending, suppressed or archived shop in public_shops');
select is_empty($$ select c.shop_id from public.public_shop_capabilities c
                   where c.shop_id::text like 'e0000000-%' $$,
  'anon: no capability of an unpublished shop in public_shop_capabilities');
reset role;
set local role authenticated;
select is_empty($$ select slug from public.public_shops where slug like 'tap-%'
                   union all select c.shop_id::text from public.public_shop_capabilities c
                   where c.shop_id::text like 'e0000000-%' $$,
  'authenticated: no unpublished shop or capability in the projections');
reset role;

-- Defence in depth: a projection written without the published filter, or one that selects the stored point, still
-- cannot publish more than projection_reader may read.
grant create on schema public to projection_reader;
create view public.tap_unfiltered with (security_barrier = true) as select slug from public.shops;
create view public.tap_location as select location from public.shops;
alter view public.tap_unfiltered owner to projection_reader;
alter view public.tap_location owner to projection_reader;
grant select on public.tap_unfiltered, public.tap_location to anon;
-- The published fixtures (ticket 06), listed before switching role: anon cannot read the shops table.
create temporary table tap_published as select slug from public.shops where listing_status = 'published';
grant select on tap_published to anon;
set local role anon;
select results_eq($$ select slug from public.tap_unfiltered order by slug $$,
  $$ select slug from tap_published order by slug $$,
  'a projection without the published filter still shows published shops only');
select throws_ok($$ select location from public.tap_location $$, '42501', null,
  'a projection cannot publish the stored point');
reset role;

-- Default privileges: an object created by a later migration starts closed.
create table public.tap_probe (id int);
create function public.tap_probe_fn() returns int language sql as 'select 1';
select ok(
  not (has_table_privilege('anon', 'public.tap_probe', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    or has_table_privilege('authenticated', 'public.tap_probe', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    or has_function_privilege('anon', 'public.tap_probe_fn()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.tap_probe_fn()', 'EXECUTE')),
  'a new table or function grants nothing to the public roles');

select * from finish();
rollback;
