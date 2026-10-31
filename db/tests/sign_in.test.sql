-- Ticket 07 on the Neon schema (D-037, ADR-0008): the sign-in rate limit is the app's alone; it runs with the caller's
-- rights. Rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(3);

select ok(not (has_function_privilege('atlas_public', 'public.take_sign_in_slot(text, text)', 'EXECUTE')
            or has_function_privilege('atlas_operator', 'public.take_sign_in_slot(text, text)', 'EXECUTE')),
  'only the app role can call take_sign_in_slot');
select ok(not has_table_privilege('atlas_public', 'public.sign_in_requests', 'SELECT,INSERT,UPDATE,DELETE'),
  'the public role has no privilege on sign_in_requests');
select is((select prosecdef from pg_proc where oid = 'public.take_sign_in_slot(text, text)'::regprocedure), false,
  'take_sign_in_slot runs with the caller''s rights');

select * from finish();
rollback;
