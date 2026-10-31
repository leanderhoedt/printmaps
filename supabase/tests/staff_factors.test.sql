-- Ticket 16 / D-043: a second factor counts for staff only once registered with a one-time set-up code; registration
-- and removal are audited whoever makes them; no API role reads the codes or writes the registrations. Rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(12);

-- U-EDITOR (seed) gets a verified factor and a set-up code, as `pnpm roles grant` would issue it.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('f0000000-0000-4000-8000-0000000000e1', 'c0000000-0000-4000-8000-000000000002', 'tap', 'totp', 'verified',
        now(), now(), 'JBSWY3DPEHPK3PXP');
delete from public.staff_enrolment_codes; -- whatever earlier runs left
insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
values ('c0000000-0000-4000-8000-000000000002', public.setup_code_hash('ABCD-EFGH-JKMN'), now() + interval '1 day',
        'tap');

select is(public.setup_code_hash(' abcd efgh-jkmn '), public.setup_code_hash('ABCDEFGHJKMN'),
          'set-up codes compare without case, spaces or dashes');

select is_empty($$
  select r.role, t.name, p.priv from (values ('anon'), ('authenticated')) r(role)
  cross join (values ('public.staff_enrolment_codes'), ('public.staff_factors')) t(name)
  cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) p(priv)
  where case when p.priv in ('INSERT', 'UPDATE') then has_any_column_privilege(r.role, t.name, p.priv)
             else has_table_privilege(r.role, t.name, p.priv) end $$,
  'no public role writes set-up codes or registrations');
select ok(not has_any_column_privilege('authenticated', 'public.staff_enrolment_codes', 'SELECT')
          and not has_any_column_privilege('anon', 'public.staff_enrolment_codes', 'SELECT'),
          'no public role reads set-up codes');
select ok(not has_any_column_privilege('service_role', 'public.staff_factors', 'UPDATE')
          and not has_table_privilege('service_role', 'public.staff_factors', 'DELETE'),
          'the request-handling role can register a factor but not change or remove a registration');

set local role service_role;
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'WRONG-CODE-0000',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'a wrong code registers nothing');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000001', 'ABCD-EFGH-JKMN',
                                       'f0000000-0000-4000-8000-0000000000e1'), false,
          'another account''s code registers nothing');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'abcd efgh jkmn',
                                       'f0000000-0000-4000-8000-0000000000e1'), true, 'the right code registers the factor');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'ABCD-EFGH-JKMN',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'a code works once');
reset role;
select results_eq($$ select actor, action, details ->> 'factor_id' from public.audit_events
                     where details ->> 'factor_id' = 'f0000000-0000-4000-8000-0000000000e1' $$,
  $$ values ('c0000000-0000-4000-8000-000000000002', 'mfa.registered', 'f0000000-0000-4000-8000-0000000000e1') $$,
  'registration writes an audit event naming the account');

-- Expired codes do nothing.
insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
values ('c0000000-0000-4000-8000-000000000005', public.setup_code_hash('OLD0-OLD0-OLD0'), now() - interval '1 second',
        'tap');
set local role service_role;
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000005', 'OLD0-OLD0-OLD0',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'an expired code registers nothing');
reset role;

-- The factor is removed: the registration goes with it, audited (removal through Supabase Auth's own API:
-- tests/integration/staff-mfa.test.ts).
delete from auth.mfa_factors where id = 'f0000000-0000-4000-8000-0000000000e1';
select is_empty($$ select 1 from public.staff_factors where factor_id = 'f0000000-0000-4000-8000-0000000000e1' $$,
                'removing the factor in Supabase Auth removes its registration');
select results_eq($$ select action from public.audit_events
                     where details ->> 'factor_id' = 'f0000000-0000-4000-8000-0000000000e1' order by id $$,
  $$ values ('mfa.registered'), ('mfa.removed') $$, 'the removal is audited too');

select * from finish();
rollback;
