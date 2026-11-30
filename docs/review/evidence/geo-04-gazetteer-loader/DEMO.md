## Local fixture demo, 2026-11-30T13:53Z (after the final review round)

Columns: places | place_names keys | polygons | the loader's sources rows.

```
before:                      5|16|BE|0
Dry run, nothing written: <out>/1-dry-run/report.md.
exit 0
after the dry run:           5|16|BE|0
Applied: <out>/2-apply/report.md, rollback in <out>/2-apply/rollback.json.
exit 0
after apply:                 20|51|BE,LU,NL|5
Applied: <out>/3-apply-again/report.md, rollback in <out>/3-apply-again/rollback.json.
exit 0
after the second apply:      20|51|BE,LU,NL|5
- Places: 0 new, 0 changed, 8 unchanged, 1 left out, 0 in the database but not in this extract (kept).
- Places: 0 new, 0 changed, 5 unchanged, 0 left out, 0 in the database but not in this extract (kept).
- Places: 0 new, 0 changed, 2 unchanged, 0 left out, 0 in the database but not in this extract (kept).
Rolled back.
exit 0
Rolled back.
exit 0
after both rollbacks:        5|16|BE|0
```
