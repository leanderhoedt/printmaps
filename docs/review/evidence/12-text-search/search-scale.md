# Text search at scale (ticket 12)

How long `search_shops` and `search_scope_counts` take with text (migration 0022), measured by `search-scale.sql` the
same way as ticket 15's (`docs/review/evidence/15-pagination/search-scale.md`): synthetic published shops inside one
transaction, `EXPLAIN (ANALYZE)` as `atlas_public`, rolled back. The names share five trade words, so a common word
matches a fifth of all shops (the worst case for ordering); one in ten has an alias.

Local stack, 2026-11-09, Postgres 18, PostGIS 3.7, laptop load average about 5 to 8 from other projects.

| Query | 5,000 shops | 20,000 shops |
|---|---|---|
| A text that matches nothing, everywhere | 47 ms | 129 ms |
| One exact name, everywhere | 80 ms | 236 ms |
| A common word ("drukkerij"), everywhere: 4,000 matches ordered at 20,000 | 62 ms | 250 ms |
| The default Explore scope (Ghent, 15 km) with that word | 57 ms | 203 ms |
| `search_scope_counts('ghent', {15, 30, 60, everywhere})` with that word | 64 ms | 217 ms |

A text search reads every published shop in scope and folds each name and alias once (`fold_text`, unaccent: stable, so
no expression index); the text itself is folded once per search. Well inside the 2 s statement timeout at Benelux
scale (thousands of shops).

**Limit (ponytail):** past about 50,000 shops, store the folded name and aliases in a column kept by a trigger and add a
`pg_trgm` GIN index on it, so the tiers start from an index instead of a scan.

Run it again: `docker exec -i print-shop-atlas-db-1 psql -U postgres -d atlas -q < docs/review/evidence/12-text-search/search-scale.sql`
(change the `generate_series` bound for another size).
