-- Ticket 16 (FR-053.3–6, D-043): a second factor counts for editor and admin access only once it is registered with a
-- one-time set-up code that an operator gave the person outside email (`pnpm roles grant`, `setup-code`, `reset-mfa`;
-- docs/ROLES.md). Anyone holding the mailbox can enrol a factor directly with Supabase Auth, but cannot register it, so
-- it never opens /admin.
-- * staff_enrolment_codes: at most one pending code per account, as a SHA-256 hash, with an expiry. The CLI writes it
--   over the privileged connection; no public role reads or writes it.
-- * staff_factors: the registered factors. A signed-in user reads their own rows (the access check, lib/auth/staff.ts);
--   no public role writes them. Removing the factor in Supabase Auth removes the row (cascade). Every insert and delete
--   writes an audit event (mfa.registered, mfa.removed), whoever makes the change.
-- * register_staff_factor: the server calls it with the request-handling role after Supabase Auth has verified the new
--   factor's first code; it consumes the code and registers the factor in one transaction.
-- Rollback (staff then need their factors registered again): `drop function public.setup_code_valid(uuid, text);
-- drop function public.register_staff_factor(uuid, text, uuid); drop table public.staff_factors, public.staff_enrolment_codes; drop function public.audit_staff_factor();
-- drop function public.setup_code_hash(text); revoke insert on public.audit_events from supabase_auth_admin; drop policy "Supabase Auth records factor removals" on public.audit_events;`.

create function public.setup_code_hash(code text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')), 'sha256'), 'hex')
$$;
revoke execute on function public.setup_code_hash(text) from public, anon, authenticated;

create table public.staff_enrolment_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  created_by text not null check (created_by <> ''),
  created_at timestamptz not null default now()
);
alter table public.staff_enrolment_codes enable row level security; -- no policy: no public role reads it
revoke all on public.staff_enrolment_codes from anon, authenticated, service_role;
grant select (user_id, code_hash, expires_at), delete on public.staff_enrolment_codes to service_role;

create table public.staff_factors (
  factor_id uuid primary key references auth.mfa_factors (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  registered_at timestamptz not null default now()
);
alter table public.staff_factors enable row level security;
create policy "users read their own registered factors" on public.staff_factors for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.staff_factors from anon, authenticated, service_role;
grant select on public.staff_factors to authenticated;
grant select (factor_id, user_id), insert (factor_id, user_id) on public.staff_factors to service_role;

-- Who made the change: the account (set by register_staff_factor) or the operator (`app.actor`), else the database user
-- (supabase_auth_admin when Supabase Auth removes a factor).
create function public.audit_staff_factor() returns trigger
language plpgsql set search_path = '' as $$
declare
  changed public.staff_factors := case tg_op when 'DELETE' then old else new end;
begin
  insert into public.audit_events (actor, action, subject_user, details)
  values (coalesce(nullif(current_setting('app.actor', true), ''), session_user),
          case tg_op when 'INSERT' then 'mfa.registered' else 'mfa.removed' end,
          changed.user_id, jsonb_build_object('factor_id', changed.factor_id));
  return null;
end
$$;
revoke execute on function public.audit_staff_factor() from public, anon, authenticated, service_role;
create trigger staff_factors_audit after insert or delete on public.staff_factors
  for each row execute function public.audit_staff_factor();
-- Supabase Auth removes factors as supabase_auth_admin, which then writes the mfa.removed event: insert only, the same
-- columns as the service role, so its rows still carry db_role and can never pass for another writer's.
grant insert (actor, action, subject_user, details) on public.audit_events to supabase_auth_admin;
create policy "Supabase Auth records factor removals" on public.audit_events for insert to supabase_auth_admin
  with check (action = 'mfa.removed');

create function public.register_staff_factor(account uuid, setup_code text, factor uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  delete from public.staff_enrolment_codes c
  where c.user_id = account and c.expires_at > now() and c.code_hash = public.setup_code_hash(setup_code);
  if not found then
    return false;
  end if;
  perform set_config('app.actor', account::text, true);
  insert into public.staff_factors (factor_id, user_id) values (factor, account);
  return true;
end
$$;
-- Checks a code before the person scans the QR code, without using it (the one hash rule: setup_code_hash).
create function public.setup_code_valid(account uuid, setup_code text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.staff_enrolment_codes c
                 where c.user_id = account and c.expires_at > now()
                   and c.code_hash = public.setup_code_hash(setup_code))
$$;
revoke execute on function public.setup_code_valid(uuid, text) from public, anon, authenticated;
grant execute on function public.setup_code_valid(uuid, text) to service_role;
revoke execute on function public.register_staff_factor(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.register_staff_factor(uuid, text, uuid) to service_role;
grant execute on function public.setup_code_hash(text) to service_role;
