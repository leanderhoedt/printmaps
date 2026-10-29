"""FR coverage check: every FR-001..FR-054 is a MUST in the spec and has a row in the traceability matrix.
Run: python3 docs/review/tools/check-fr-coverage.py   (exit 1 on any gap)
"""
import pathlib, re, sys

root = pathlib.Path(__file__).resolve().parents[3]
spec = (root / 'docs/01-PRODUCT-SPEC.md').read_text()
matrix = (root / 'docs/review/CONSISTENCY-AUDIT.md').read_text()
spec_frs = {int(n) for n in re.findall(r'\*\*FR-0(\d\d) MUST', spec)}
rows = {int(n) for n in re.findall(r'^\| 0(\d\d) \|', matrix, re.M)}
expected = set(range(1, 55))
gaps = {'spec': sorted(expected - spec_frs), 'matrix': sorted(expected - rows)}
print(f"spec MUST FRs: {len(spec_frs)}  matrix rows: {len(rows)}  gaps: {gaps}")
sys.exit(1 if gaps['spec'] or gaps['matrix'] else 0)
