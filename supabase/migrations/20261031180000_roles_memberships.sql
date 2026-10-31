-- Ticket 10 (FR-053.1–2, FR-024, FR-026, docs/03 "Authorization / security", D-034, D-037): roles, shop memberships and
-- an audit log, with the authorisation boundary in the database.
-- * role_assignments: editor and admin roles. No application role can write it: not anon, not authenticated, not the
--   service role that handles requests (FR-053.1). Roles change only through `pnpm roles` over a separate privileged
--   connection (docs/ROLES.md). A signed-in user can read only their own roles; user or app metadata confers nothing.
-- * shop_memberships: which account manages which shop. No API role can write it either, not even service_role: a
--   membership comes only from the privileged connection, or from the audited claim decision that ticket 39 adds. A
--   user can read only their own. A new account has none (D-037).
-- * audit_events: append-only. Every insert, update and delete of a role or membership writes one through a trigger,
--   whoever makes it; a truncate of either table writes one too.
-- Owners and editors still write no listing table directly: owner edits are reviewed proposals (FR-026, ticket 34 on)
-- and editor actions are audited server actions behind MFA (ticket 16). So no write policy exists for any API role.
-- Rollback (drops role and membership data; export it first): `drop table public.audit_events, public.shop_memberships,
-- public.role_assignments; drop function public.audit_change(); drop type public.app_role;` (the triggers go with the
-- tables).

create type public.app_role as enum ('editor', 'admin');

create table public.role_assignments (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_at timestamptz not null default now(),
  granted_by text not null check (granted_by <> ''),
  primary key (user_id, role)
);
alter table public.role_assignments enable row level security;
create policy "users read their own roles" on public.role_assignments for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.role_assignments to authenticated;
revoke insert, update, delete, truncate, references, trigger, maintain on public.role_assignments
  from anon, authenticated, service_role;

create table public.shop_memberships (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now(),
  granted_by text not null check (granted_by <> ''),
  primary key (shop_id, user_id)
);
create index shop_memberships_user on public.shop_memberships (user_id);
alter table public.shop_memberships enable row level security;
create policy "users read their own memberships" on public.shop_memberships for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.shop_memberships to authenticated;
revoke insert, update, delete, truncate, references, trigger, maintain on public.shop_memberships
  from anon, authenticated, service_role;

create table public.audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text not null,
  action text not null,
  subject_user uuid,
  details jsonb not null default '{}',
  db_role text not null default current_user -- who wrote the row; no API role can set it
);
alter table public.audit_events enable row level security; -- no policy: editors read it through ticket 16's admin views
-- Append-only for the request-handling role, which logs other events (sign-ins, FR-053.6) but cannot set db_role, so a
-- row it writes can never pass for one a trigger wrote.
revoke all on public.audit_events from service_role;
grant select on public.audit_events to service_role;
grant insert (actor, action, subject_user, details) on public.audit_events to service_role;

-- Who made the change: the operator name `pnpm roles` sets (`app.actor`), else the database user. One function for both
-- tables; the action names the table and the operation (role.granted, membership.revoked, role.changed, …).
create function public.audit_change() returns trigger
language plpgsql set search_path = '' as $$
declare
  subject text := case tg_table_name when 'role_assignments' then 'role' else 'membership' end;
  actor text := coalesce(nullif(current_setting('app.actor', true), ''), session_user);
  changed jsonb;
begin
  if tg_op = 'TRUNCATE' then
    insert into public.audit_events (actor, action) values (actor, subject || '.truncated');
    return null;
  end if;
  changed := case tg_op when 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.audit_events (actor, action, subject_user, details)
  values (actor,
          subject || case tg_op when 'INSERT' then '.granted' when 'DELETE' then '.revoked' else '.changed' end,
          (changed ->> 'user_id')::uuid,
          (changed - 'user_id' - 'granted_at' - 'granted_by')
          || case when tg_op = 'UPDATE' then jsonb_build_object('before', to_jsonb(old)) else '{}' end);
  return null;
end
$$;
create trigger role_assignments_audit after insert or update or delete on public.role_assignments
  for each row execute function public.audit_change();
create trigger role_assignments_audit_truncate after truncate on public.role_assignments
  for each statement execute function public.audit_change();
create trigger shop_memberships_audit after insert or update or delete on public.shop_memberships
  for each row execute function public.audit_change();
create trigger shop_memberships_audit_truncate after truncate on public.shop_memberships
  for each statement execute function public.audit_change();
