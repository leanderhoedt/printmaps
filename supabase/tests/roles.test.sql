-- Ticket 10 (FR-053.1): no application role can write role assignments: not anon, not authenticated, not the service
-- role that handles requests. Memberships and the audit log are not writable by the public roles; the audit log is
-- append-only for the service role. Rolled back. Run: `pnpm test:db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is_empty($$
  select r.role, t.name, p.priv from (values ('anon'), ('authenticated'), ('service_role')) r(role)
  cross join (values ('public.role_assignments'), ('public.shop_memberships')) t(name)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) p(priv)
  where case when p.priv in ('INSERT', 'UPDATE', 'REFERENCES') then has_any_column_privilege(r.role, t.name, p.priv)
             else has_table_privilege(r.role, t.name, p.priv) end $$,
  'anon, authenticated and service_role cannot insert, update, delete or truncate role_assignments');
select ok(not has_column_privilege('service_role', 'public.audit_events', 'db_role', 'INSERT'),
  'service_role can log events but cannot set db_role, so it cannot forge a trigger-written row');
select is_empty($$
  select r.role, p.priv from (values ('anon'), ('authenticated')) r(role)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
  where has_table_privilege(r.role, 'public.shop_memberships', p.priv)
     or has_table_privilege(r.role, 'public.audit_events', p.priv) $$,
  'the public roles cannot write memberships or the audit log');
select ok(not (has_table_privilege('service_role', 'public.audit_events', 'UPDATE')
            or has_table_privilege('service_role', 'public.audit_events', 'DELETE')
            or has_table_privilege('service_role', 'public.audit_events', 'TRUNCATE')),
  'the audit log is append-only for service_role');
select ok(not has_table_privilege('anon', 'public.role_assignments', 'SELECT'), 'anon cannot read role assignments');

-- Every change to a role writes an audit event, whoever makes it (the log is append-only, so count only this test's).
create temporary table tap_since as select coalesce(max(id), 0) as id from public.audit_events;
insert into public.role_assignments (user_id, role, granted_by)
values ('c0000000-0000-4000-8000-000000000005', 'editor', 'pgtap');
delete from public.role_assignments where user_id = 'c0000000-0000-4000-8000-000000000005' and role = 'editor';
select results_eq($$ select action from public.audit_events
                     where subject_user = 'c0000000-0000-4000-8000-000000000005' and id > (select id from tap_since)
                     order by id $$,
  $$ values ('role.granted'), ('role.revoked') $$,
  'granting and revoking a role writes two audit events');
insert into public.shop_memberships (shop_id, user_id, granted_by)
values ('d0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000005', 'pgtap');
update public.shop_memberships set granted_by = 'pgtap2'
where shop_id = 'd0000000-0000-4000-8000-000000000002' and user_id = 'c0000000-0000-4000-8000-000000000005';
delete from public.shop_memberships
where shop_id = 'd0000000-0000-4000-8000-000000000002' and user_id = 'c0000000-0000-4000-8000-000000000005';
select results_eq($$ select action from public.audit_events
                     where subject_user = 'c0000000-0000-4000-8000-000000000005' and id > (select id from tap_since)
                       and action like 'membership.%' order by id $$,
  $$ values ('membership.granted'), ('membership.changed'), ('membership.revoked') $$,
  'every membership insert, update and delete writes an audit event');
select * from finish();
rollback;
