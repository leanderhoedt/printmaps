-- Q6 (owner ruling 2026-11-10, D-062): NL and FR aliases are activated one by one, each once a native print-trade
-- reviewer has checked it, without a redeploy or a taxonomy rewrite. `reviewed_aliases` holds the aliases search may
-- read (a subset of aliases_nl and aliases_fr: content-sync checks it, and so does the table); it replaces 0029's
-- whole-entry flag `aliases_reviewed`, which no alias had yet (content/taxonomy is the record either way).
-- Rollback, in a new migration: re-add 0029's column, revert lib/discovery/facets.ts and scripts/content-sync.ts to
-- read and write it, and run `pnpm content:sync`.
alter table public.taxonomy_terms add column reviewed_aliases text[] not null default '{}';
update public.taxonomy_terms set reviewed_aliases = aliases_nl || aliases_fr where aliases_reviewed;
alter table public.taxonomy_terms add constraint taxonomy_terms_reviewed_aliases
  check (reviewed_aliases <@ (aliases_nl || aliases_fr));
alter table public.taxonomy_terms drop column aliases_reviewed;
