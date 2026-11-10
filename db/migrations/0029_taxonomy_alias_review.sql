-- Ticket 19 (Q6, D-059): a taxonomy term's NL and FR aliases are stored as proposed, so ticket 92's business-word guard
-- (0027) knows them, but search reads them only once a native print-trade reviewer has checked them. content-sync sets
-- aliases_reviewed from the taxonomy file's `aliases_reviewed` sign-off. The public roles read the table whole (0001).
-- Rollback, in a new migration: drop the column.
alter table public.taxonomy_terms add column aliases_reviewed boolean not null default false;
