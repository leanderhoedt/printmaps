-- Ticket 10 on the Neon schema (FR-053.1, ADR-0008): no login role but the operator's can write role assignments or
-- memberships; the audit log is append-only for the app; every change writes an audit event. Rolled back.
begin;
-- The checks switch roles. On Neon the migration owner is not a superuser, so it takes membership for this
-- transaction only (rolled back).
grant atlas_operator to current_user;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(7);

select is_empty($$
  select r.role, t.name, p.priv from (values ('atlas_public'), ('atlas_app'), ('atlas_auth')) r(role)
  cross join (values ('public.role_assignments'), ('public.shop_memberships')) t(name)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
  where case when p.priv in ('INSERT', 'UPDATE', 'REFERENCES') then has_any_column_privilege(r.role, t.name, p.priv)
             else has_table_privilege(r.role, t.name, p.priv) end $$,
  'the public, app and Better Auth roles cannot insert, update, delete or truncate roles or memberships (FR-053.1)');
select ok(not (has_column_privilege('atlas_app', 'public.audit_events', 'db_role', 'INSERT')
            or has_column_privilege('atlas_operator', 'public.audit_events', 'db_role', 'INSERT')),
  'the app and the operator can log events but cannot set db_role, so they cannot forge a trigger-written row');
select ok(not exists (select from (values ('atlas_public'), ('atlas_app'), ('atlas_auth'), ('atlas_operator')) r(role)
                      where has_table_privilege(r.role, 'public.audit_events', 'UPDATE')
                         or has_table_privilege(r.role, 'public.audit_events', 'DELETE')
                         or has_table_privilege(r.role, 'public.audit_events', 'TRUNCATE')),
  'the audit log is append-only for every login role');
select ok(not has_table_privilege('atlas_public', 'public.role_assignments', 'SELECT'),
  'the public role cannot read role assignments');
select ok(not has_table_privilege('atlas_operator', 'public.role_assignments', 'UPDATE'),
  'the operator grants and revokes; it does not rewrite an assignment');

create temporary table tap_since as select coalesce(max(id), 0) as id from public.audit_events;
grant select on tap_since to atlas_operator;
set local role atlas_operator;
select set_config('app.actor', 'pgtap', true);
insert into public.role_assignments (user_id, role, granted_by)
values ('c0000000-0000-4000-8000-000000000005', 'editor', 'pgtap');
delete from public.role_assignments where user_id = 'c0000000-0000-4000-8000-000000000005' and role = 'editor';
insert into public.shop_memberships (shop_id, user_id, granted_by)
values ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000005', 'pgtap');
delete from public.shop_memberships
where shop_id = 'd0000000-0000-4000-8000-000000000002' and user_id = 'c0000000-0000-4000-8000-000000000005';
reset role;
select results_eq($$ select actor, action from public.audit_events
                     where subject_user = 'c0000000-0000-4000-8000-000000000005' and id > (select id from tap_since)
                     order by id $$,
  $$ values ('pgtap', 'role.granted'), ('pgtap', 'role.revoked'), ('pgtap', 'membership.granted'),
            ('pgtap', 'membership.revoked') $$,
  'the operator''s grants and revocations write audit events naming the operator');
select is((select db_role from public.audit_events where id > (select id from tap_since) order by id limit 1),
  'atlas_operator', 'the audit row records the database role that wrote it');

select * from finish();
rollback;
