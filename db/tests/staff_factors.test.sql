-- Ticket 16's rules on the Neon schema (D-043, ADR-0008; code in ticket 84): one factor per account; it counts only once
-- registered with the account's own unexpired set-up code, used once; registration and removal are audited; the app can
-- never remove a registered factor or rewrite a secret. Rolled back.
begin;
-- The checks switch roles. On Neon the migration owner is not a superuser, so it takes membership for this
-- transaction only (rolled back).
grant atlas_app, atlas_operator to current_user;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
grant usage on schema extensions to atlas_app;
grant execute on all functions in schema extensions to atlas_app;
select plan(19);

delete from public.staff_enrolment_codes; -- whatever an earlier run left
insert into public.staff_factors (id, user_id, secret_ciphertext)
values ('f0000000-0000-4000-8000-0000000000e1', 'c0000000-0000-4000-8000-000000000002', 'ciphertext');
insert into public.staff_enrolment_codes (user_id, code_hash, expires_at, created_by)
values ('c0000000-0000-4000-8000-000000000002', public.setup_code_hash('ABCD-EFGH-JKMN'), now() + interval '1 day',
        'tap'),
       ('c0000000-0000-4000-8000-000000000005', public.setup_code_hash('OLD0-OLD0-OLD0'), now() - interval '1 second',
        'tap');

select is(public.setup_code_hash(' abcd efgh-jkmn '), public.setup_code_hash('ABCDEFGHJKMN'),
          'set-up codes compare without case, spaces or dashes');
select throws_ok($$ insert into public.staff_factors (user_id, secret_ciphertext)
                    values ('c0000000-0000-4000-8000-000000000002', 'second') $$, '23505', null,
                 'one factor per account');

set local role atlas_app;
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'WRONG-CODE-0000',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'a wrong code registers nothing');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000001', 'ABCD-EFGH-JKMN',
                                       'f0000000-0000-4000-8000-0000000000e1'), false,
          'another account''s code registers nothing');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000005', 'OLD0-OLD0-OLD0',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'an expired code registers nothing');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'abcd efgh jkmn',
                                       'f0000000-0000-4000-8000-0000000000e1'), true, 'the right code registers the factor');
select is(public.register_staff_factor('c0000000-0000-4000-8000-000000000002', 'ABCD-EFGH-JKMN',
                                       'f0000000-0000-4000-8000-0000000000e1'), false, 'a code works once');
select throws_ok($$ update public.staff_factors set secret_ciphertext = 'swapped'
                    where id = 'f0000000-0000-4000-8000-0000000000e1' $$, '42501', null,
                 'the app cannot rewrite a secret');
select throws_ok($$ update public.staff_factors set registered_at = null
                    where id = 'f0000000-0000-4000-8000-0000000000e1' $$, '42501', null,
                 'the app cannot unregister a factor, so it cannot clear one to delete it (migration 0004)');
select throws_ok($$ update public.staff_factors set registered_at = now()
                    where user_id = 'c0000000-0000-4000-8000-000000000002' $$, '42501', null,
                 'the app cannot register a factor without the set-up code');
select throws_ok($$ insert into public.staff_factors (user_id, secret_ciphertext, registered_at)
                    values ('c0000000-0000-4000-8000-000000000005', 'x', now()) $$, '42501', null,
                 'the app cannot insert a factor already registered');
select throws_ok($$ select code_hash from public.staff_enrolment_codes $$, '42501', null,
                 'the app cannot read set-up code hashes (migration 0005)');
select throws_ok($$ delete from public.staff_enrolment_codes $$, '42501', null,
                 'the app cannot delete an operator''s set-up code');
select throws_ok($$ update public.staff_factors set last_used_step = 99999999999
                    where id = 'f0000000-0000-4000-8000-0000000000e1' $$, '42501', null,
                 'the app cannot push the replay guard into the future and lock staff out');
delete from public.staff_factors where id = 'f0000000-0000-4000-8000-0000000000e1';
reset role;
select is((select pg_get_userbyid(p.proowner)::text || ',' || p.prosecdef from pg_proc p
           where p.oid = 'public.register_staff_factor(uuid, text, uuid)'::regprocedure),
          'staff_registrar,true', 'registration runs as its own NOLOGIN owner, the only role that sets registered_at');
select isnt((select registered_at from public.staff_factors where id = 'f0000000-0000-4000-8000-0000000000e1'), null,
            'the app cannot remove a registered factor (only an operator reset can)');

select results_eq($$ select actor, action from public.audit_events
                     where details ->> 'factor_id' = 'f0000000-0000-4000-8000-0000000000e1' $$,
  $$ values ('c0000000-0000-4000-8000-000000000002', 'mfa.registered') $$,
  'registration writes an audit event naming the account');

set local role atlas_operator;
select set_config('app.actor', 'tap-operator', true);
delete from public.staff_factors where id = 'f0000000-0000-4000-8000-0000000000e1';
reset role;
select results_eq($$ select actor, action from public.audit_events
                     where details ->> 'factor_id' = 'f0000000-0000-4000-8000-0000000000e1' order by id $$,
  $$ values ('c0000000-0000-4000-8000-000000000002', 'mfa.registered'), ('tap-operator', 'mfa.removed') $$,
  'an operator reset removes the factor, audited with the operator''s name');

-- An abandoned set-up (never registered) is no factor: removing it is not an event.
insert into public.staff_factors (id, user_id, secret_ciphertext)
values ('f0000000-0000-4000-8000-0000000000e2', 'c0000000-0000-4000-8000-000000000005', 'ciphertext');
set local role atlas_app;
delete from public.staff_factors where id = 'f0000000-0000-4000-8000-0000000000e2';
reset role;
select is_empty($$ select 1 from public.audit_events where details ->> 'factor_id' = 'f0000000-0000-4000-8000-0000000000e2'
                   union all select 1 from public.staff_factors where id = 'f0000000-0000-4000-8000-0000000000e2' $$,
  'the app drops an abandoned set-up, and that is not an audit event');

select * from finish();
rollback;
