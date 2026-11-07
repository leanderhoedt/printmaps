-- Ticket 25 (FR-035, FR-048, docs/ROLES.md): the publishing functions' owner may change a listing's status, precision
-- and their reason and time, and nothing else; no login role may act as it; the app role still writes no listing table.
-- Rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(7);

select is(
  (select array_agg(c.column_name::text order by c.column_name) from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'shops'
     and has_column_privilege('listing_publisher', 'public.shops', c.column_name, 'UPDATE')),
  array['listing_status', 'location_precision', 'status_changed_at', 'status_reason', 'updated_at'],
  'listing_publisher updates only the status, the precision, their reason and time, and updated_at');
select ok(not has_any_column_privilege('listing_publisher', 'public.shops', 'INSERT')
          and not has_table_privilege('listing_publisher', 'public.shops', 'DELETE'),
  'listing_publisher cannot create or delete listings');
select is_empty($$
  select r.rolname from pg_roles r
  where pg_has_role(r.oid, 'listing_publisher', 'MEMBER') and r.rolcanlogin
    and r.rolname in ('atlas_public', 'atlas_app', 'atlas_auth', 'atlas_operator') $$,
  'no login role of the app is a member of listing_publisher');
select is_empty($$
  select r.role from (values ('atlas_public'), ('atlas_app'), ('atlas_auth')) r(role)
  where has_any_column_privilege(r.role, 'public.shops', 'UPDATE')
     or has_any_column_privilege(r.role, 'public.shops', 'INSERT')
     or has_table_privilege(r.role, 'public.shops', 'DELETE') $$,
  'the public, app and Better Auth roles still write no listing directly (docs/ROLES.md)');
select is_empty($$
  select r.role from (values ('atlas_public'), ('projection_reader'), ('ranking_reader')) r(role)
  where has_column_privilege(r.role, 'public.shops', 'status_reason', 'SELECT') $$,
  'no public path reads why a listing was suppressed');

select is(
  (select array_agg(c.column_name::text order by c.column_name) from information_schema.columns c
   where c.table_schema = 'auth' and c.table_name = 'session'
     and has_column_privilege('listing_publisher', 'auth.session', c.column_name, 'SELECT')),
  array['createdAt', 'expiresAt', 'id', 'token', 'userId'],
  'listing_publisher reads only what the staff check needs of a session (ADR-0008 amendment, 2026-11-07)');
select is_empty($$
  select t.name, p.priv from (values ('auth.session'), ('auth."user"'), ('auth.account'), ('auth.verification')) t(name)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
  where case when p.priv in ('INSERT', 'UPDATE') then has_any_column_privilege('listing_publisher', t.name, p.priv)
             else has_table_privilege('listing_publisher', t.name, p.priv) end
  union all
  select t.name, 'SELECT' from (values ('auth."user"'), ('auth.account'), ('auth.verification')) t(name)
  where has_any_column_privilege('listing_publisher', t.name, 'SELECT') $$,
  'listing_publisher writes nothing in schema auth and reads no account, credential or sign-in token');

select * from finish();
rollback;
