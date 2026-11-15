-- Ticket 99 (ADR-0011, R2): a withdrawn, taken-down or purged image's record goes first and its files after, so a
-- revocation never waits on the store (delivery checks the database before it reads a file: a file without its record
-- is never served). A file deletion that fails is left to the retention job, which asks this function which of the
-- store's files have no record any more, and deletes them.
-- - Input: record ids (the uuid part of `object_key`, as the store's file names carry it); output: those no record has.
-- - Owned by retention_purger, which already reads media_assets.object_key (0037).
--
-- Rollback, in a new migration: drop the function.

create function public.media_orphans(ids text[]) returns setof text
language sql stable security definer set search_path = '' as $$
  select i from unnest(ids) i
  where i ~ '^[0-9a-f-]{36}$'
    and not exists (select from public.media_assets a where a.object_key like i || '.%')
$$;

grant create on schema public to retention_purger;
alter function public.media_orphans(text[]) owner to retention_purger;
revoke create on schema public from retention_purger;
revoke execute on function public.media_orphans(text[]) from public;
grant execute on function public.media_orphans(text[]) to atlas_app;
