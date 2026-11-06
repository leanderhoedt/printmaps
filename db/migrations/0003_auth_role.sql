-- Better Auth's own login role (ticket 88 privilege review, owner ruling 2026-11-06 §5, ADR-0008). Until now Better
-- Auth shared atlas_app, so the credential that files nominations and records staff step-ups could also mint sign-in
-- tokens and sessions for any account. Now only atlas_auth writes schema auth, and it reaches nothing else: no role,
-- membership, factor, step-up, audit or listing table. atlas_app keeps no right on schema auth at all. Rollback: grant
-- atlas_app 0001's rights on schema auth again and drop atlas_auth, in a new migration; no data changes.
do $$
begin
  if not exists (select from pg_roles where rolname = 'atlas_auth') then
    create role atlas_auth login noinherit;
  end if;
end
$$;

grant usage on schema auth to atlas_auth;
-- Better Auth names its tables without a schema (a role setting, so it also holds behind Neon's pooler).
alter role atlas_auth set search_path = auth;
create policy "better auth manages its records" on auth."user" for all to atlas_auth using (true) with check (true);
create policy "better auth manages its records" on auth.session for all to atlas_auth using (true) with check (true);
create policy "better auth manages its records" on auth.account for all to atlas_auth using (true) with check (true);
create policy "better auth manages its records" on auth.verification for all to atlas_auth
  using (true) with check (true);
-- Only what sign-in needs: no DELETE on accounts (the cascade would drop roles and memberships), no change of an address.
grant select, insert on auth."user", auth.account to atlas_auth;
grant update (name, "emailVerified", image, "updatedAt") on auth."user" to atlas_auth;
grant select, insert, update, delete on auth.session, auth.verification to atlas_auth;

revoke all on auth."user", auth.session, auth.account, auth.verification from atlas_app;
drop policy "app manages auth records" on auth."user";
drop policy "app manages auth records" on auth.session;
drop policy "app manages auth records" on auth.account;
drop policy "app manages auth records" on auth.verification;
revoke usage on schema auth from atlas_app;
alter role atlas_app set search_path = public;
