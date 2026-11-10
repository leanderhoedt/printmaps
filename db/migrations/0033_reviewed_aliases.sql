-- Q6 (owner ruling 2026-11-10, D-062): NL and FR aliases are activated one by one, each once a native print-trade
-- reviewer has checked it, without a redeploy or a taxonomy rewrite. `reviewed_aliases` holds the aliases search may
-- read (a subset of aliases_nl and aliases_fr, checked by content-sync); 0029's aliases_reviewed stays true when any is.
-- Rollback, in a new migration: drop the column (search then reads 0029's whole-entry flag again).
alter table public.taxonomy_terms add column reviewed_aliases text[] not null default '{}';
update public.taxonomy_terms set reviewed_aliases = aliases_nl || aliases_fr where aliases_reviewed;
