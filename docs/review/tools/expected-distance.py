"""Mean distance from an anchor to a point drawn uniformly from a disc (D-028 / ADR-0005).

f(u) = E[|a - p|] / R for an anchor at distance u = d/R from the disc centre.
Exact values: f(0) = 2/3, f(1) = 32/(9*pi). For u > 3 the series f(u) ~ u + 1/(8u) is within 1e-4.
Run: python3 docs/review/tools/expected-distance.py  -> prints the table and runs the self-checks (exit 1 on failure).
"""
import math, sys

def f(u, nr=600, nt=1440):
    # Polar midpoint rule over the unit disc; area element r dr dtheta, density 1/pi.
    s = 0.0
    for i in range(nr):
        r = (i + 0.5) / nr
        for j in range(nt):
            t = (j + 0.5) * 2 * math.pi / nt
            s += math.sqrt(u * u + r * r - 2 * u * r * math.cos(t)) * r
    return s * (1 / nr) * (2 * math.pi / nt) / math.pi

if __name__ == '__main__':
    table = [(round(k * 0.1, 1), f(k * 0.1)) for k in range(31)]
    for u, v in table:
        print(f"{u:.1f}\t{v:.5f}")
    ok = abs(table[0][1] - 2 / 3) < 1e-3 and abs(table[10][1] - 32 / (9 * math.pi)) < 1e-3 \
        and abs(table[30][1] - (3 + 1 / 24)) < 2e-3
    print('self-check', 'ok' if ok else 'FAILED')
    sys.exit(0 if ok else 1)
