-- Geo-expansion ticket 01 (ADR-0012 §2, §5; ADR-0008 allowlist): the country rules are public reference data; only the
-- operator changes a publication, and only that column; no app role writes a country; a row is created closed; a
-- change is audited and dated. Rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(7);

select ok((select relrowsecurity from pg_class where oid = 'public.countries'::regclass),
  'countries has row-level security');
select is(
  (select array_agg(c.column_name::text order by c.column_name) from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = 'countries'
     and has_column_privilege('atlas_operator', 'public.countries', c.column_name, 'UPDATE')),
  array['publication'],
  'atlas_operator updates the publication and nothing else of a country');
select is_empty($$
  select r.rolname from pg_roles r
  where r.rolname <> 'atlas_operator' and r.rolname !~ '^pg_' and not r.rolsuper
    and pg_get_userbyid((select relowner from pg_class where oid = 'public.countries'::regclass)) <> r.rolname
    and (has_any_column_privilege(r.oid, 'public.countries', 'UPDATE')
         or has_any_column_privilege(r.oid, 'public.countries', 'INSERT')
         or has_table_privilege(r.oid, 'public.countries', 'DELETE')) $$,
  'no role but the operator (and the migration owner) writes a country: no app role, no owner role');
select is_empty($$
  select r.role from (values ('atlas_public'), ('nomination_reviewer'), ('report_reviewer'), ('catalogue_importer'),
                             ('listing_publisher'), ('atlas_operator')) r(role)
  where not has_table_privilege(r.role, 'public.countries', 'SELECT') $$,
  'the public, every role whose writes run check_shop_place, the publisher and the operator read the rules');
select throws_ok(
  $$insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format, publication)
    values ('XQ', 'Fixtureland', 'format', '^[0-9]{4}$', '994', '{place}', 'test')$$,
  '23514', null, 'a country is created closed, whoever inserts it');

-- As the operator: a change is dated and audited with its actor.
insert into public.countries (code, name_en, postal_check, postal_pattern, calling_code, address_format)
values ('XQ', 'Fixtureland', 'format', '^[0-9]{4}$', '994', '{place}');
grant atlas_operator to current_user;
set local role atlas_operator;
select set_config('app.actor', 'pgtap-operator', true);
update public.countries set publication = 'test' where code = 'XQ';
reset role;
select is((select publication_set_on from public.countries where code = 'XQ'), current_date,
  'the change is dated');
select is((select actor || ' ' || (details ->> 'to') || ' ' || db_role from public.audit_events
           where action = 'country.publication_changed' and details ->> 'country' = 'XQ'),
  'pgtap-operator test atlas_operator',
  'the change is audited with the operator''s name, and the operator''s role as its writer (db_role)');

select * from finish();
rollback;
