-- Review of the privilege split (ticket 88, D-047). Rollback: the inverse grants, owner and attribute changes below,
-- in a new migration; nothing here changes data.
--
-- 1. Only the set-up code registers a factor. atlas_app could set staff_factors.registered_at itself, so a holder of
--    DATABASE_URL_APP could clear and delete an admin's factor, copy in a sealed secret it knows (an editor's own) and
--    register it without the code. Now register_staff_factor runs as its own NOLOGIN owner, staff_registrar, the only
--    role that may change registered_at; atlas_app keeps only last_used_step (the replay guard).
-- 2. atlas_auth keeps only what Better Auth 1.7.10's magic-link sign-in writes: accounts are created (`user`) and
--    marked verified, tokens are inserted and consumed by DELETE, sessions are created, refreshed and deleted.
do $$
begin
  if not exists (select from pg_roles where rolname = 'staff_registrar') then
    create role staff_registrar nologin noinherit;
  end if;
end
$$;
-- The migration role must be able to own, replace and drop what this role owns (Neon: no superuser).
grant staff_registrar to current_user;

create policy "registrar checks codes" on public.staff_enrolment_codes for select to staff_registrar using (true);
create policy "registrar uses codes" on public.staff_enrolment_codes for delete to staff_registrar using (true);
grant select (user_id, code_hash, expires_at), delete on public.staff_enrolment_codes to staff_registrar;
-- An UPDATE that reads columns checks the new row against the SELECT policy too, so it must see registered rows.
create policy "registrar reads factors" on public.staff_factors for select to staff_registrar using (true);
create policy "registrar registers it" on public.staff_factors for update to staff_registrar
  using (registered_at is null) with check (registered_at is not null);
grant select (id, user_id, registered_at), update (registered_at) on public.staff_factors to staff_registrar;
-- The audit trigger on staff_factors writes mfa.registered as the function's owner.
create policy "registrar audits registration" on public.audit_events for insert to staff_registrar with check (true);
grant insert (actor, action, subject_user, details) on public.audit_events to staff_registrar;
grant usage on schema extensions to staff_registrar; -- setup_code_hash uses pgcrypto's digest
grant execute on function public.setup_code_hash(text) to staff_registrar;

alter function public.register_staff_factor(uuid, text, uuid) security definer;
grant create on schema public to staff_registrar;
alter function public.register_staff_factor(uuid, text, uuid) owner to staff_registrar;
revoke create on schema public from staff_registrar;

revoke update (registered_at) on public.staff_factors from atlas_app;
drop policy "app records use and registration" on public.staff_factors;
create policy "app records code use" on public.staff_factors for update to atlas_app using (true) with check (true);

revoke insert on auth.account from atlas_auth;
revoke update on auth.verification from atlas_auth;
revoke update (name, image) on auth."user" from atlas_auth;
