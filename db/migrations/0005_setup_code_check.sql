-- Second review of D-047 (ticket 88). Rollback: the inverse grants, policies and attribute changes below, in a new
-- migration; nothing here changes data.
--
-- 1. atlas_app no longer reads set-up code hashes or deletes codes. It checks a code only through setup_code_valid,
--    which now runs as staff_registrar, like the registration that consumes the code; so a holder of DATABASE_URL_APP
--    can neither attack a hash offline nor wipe an operator's code.
-- 2. A recorded TOTP step can be at most two steps ahead of the database's clock (the code window plus clock skew), so
--    the same holder cannot push last_used_step into the future and lock every editor out of step-up.
alter function public.setup_code_valid(uuid, text) security definer;
grant create on schema public to staff_registrar;
alter function public.setup_code_valid(uuid, text) owner to staff_registrar;
revoke create on schema public from staff_registrar;
drop policy "app checks codes" on public.staff_enrolment_codes;
drop policy "app uses codes" on public.staff_enrolment_codes;
revoke all on public.staff_enrolment_codes from atlas_app;

drop policy "app records code use" on public.staff_factors;
create policy "app records code use" on public.staff_factors for update to atlas_app
  using (true) with check (last_used_step <= floor(extract(epoch from now()) / 30) + 2);
