-- Ticket 07 (D-034, D-037): the sign-in rate limit is closed to the public roles. Only the service role (the sign-in
-- Server Action) calls the function, which runs with the caller's rights. Rolled back. Run: `pnpm test:db`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select ok(
  not (has_function_privilege('anon', 'public.take_sign_in_slot(text, text)', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.take_sign_in_slot(text, text)', 'EXECUTE')),
  'anon and authenticated cannot call take_sign_in_slot');
select ok(has_function_privilege('service_role', 'public.take_sign_in_slot(text, text)', 'EXECUTE'),
  'the service role can call take_sign_in_slot');
select ok(
  not (has_table_privilege('anon', 'public.sign_in_requests', 'SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated', 'public.sign_in_requests', 'SELECT,INSERT,UPDATE,DELETE')),
  'anon and authenticated have no privilege on sign_in_requests');
select is((select prosecdef from pg_proc where oid = 'public.take_sign_in_slot(text, text)'::regprocedure), false,
  'take_sign_in_slot runs with the caller''s rights');

select * from finish();
rollback;
