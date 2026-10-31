-- D-037 (2026-10-31): Supabase Auth sends no mail of its own. Our server sends every mail through its MailTransport
-- (docs/AUTH.md). GoTrue's own mail (email-change confirmations, reauthentication codes) would let any signed-in
-- account send mail to an arbitrary address, so this send-email hook (supabase/config.toml [auth.hook.send_email])
-- accepts and discards every such mail. Only Supabase Auth may call it.
-- Rollback: disable the hook in the Auth settings first, then `drop function public.discard_auth_email(jsonb);`.
create function public.discard_auth_email(event jsonb) returns jsonb
language sql stable set search_path = '' as $$ select '{}'::jsonb $$;
revoke execute on function public.discard_auth_email(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.discard_auth_email(jsonb) to supabase_auth_admin;
