"""Natural Earth (public domain) -> small, clipped, simplified GeoJSON for the landing validation map.

Usage (treat downloads as untrusted data: run with -I, pass paths, never execute anything from the download dir):
    python3 -I build-geo.py <natural-earth-geojson-dir> <output-dir>
    python3 -I build-geo.py --world <110m|50m> <natural-earth-geojson-dir> <output-dir>
The first builds the Belgian neighbourhood's 1:10m layers (coordinates rounded to 4 decimals, ~11 m); --world builds the
world sheet under them (geo-expansion ticket 18; 2 decimals, ~1 km). Standard library only.
"""
import json
import math
import os
import re
import sys

DATA_BBOX = (-2.5, 47.2, 10.5, 54.8)   # Belgium + neighbours + southern North Sea
# The world sheet's simplification by Natural Earth scale, in degrees.
WORLD_TOL = {'110m': 0.0, '50m': 0.02}
def outside(lap):
    """Everything but DATA_BBOX, where the finer layers draw the neighbourhood, in four boxes reaching `lap` into it."""
    w, s, e, n = DATA_BBOX
    return [(-180, -90, w + lap, 90), (e - lap, -90, 180, 90), (w, -90, e, s + lap), (w, n - lap, e, 90)]


# Land overlaps the finer layer and itself a little (same opaque colour, so no seam shows); border lines must not.
LAND_OUTSIDE, LINE_OUTSIDE = outside(0.05), outside(0)
NEAR_BBOX = (1.6, 49.2, 7.1, 52.2)     # detail layers (urban, roads, rail) only near Belgium
COUNTRIES = {'BEL': 'Belgium', 'NLD': 'Netherlands', 'LUX': 'Luxembourg', 'FRA': 'France', 'DEU': 'Germany', 'GBR': 'United Kingdom'}
# Curated places: NE name -> (English label, rank 1-3, label side). Rank drives zoom visibility.
# The town's own name where it differs from the English label (OpenStreetMap's `name`), shown beneath it (owner ruling
# of 2026-11-09: never English names alone).
OWN = {'Antwerp': 'Antwerpen', 'Ghent': 'Gent', 'Bruges': 'Brugge', 'Brussels': 'Bruxelles - Brussel', 'Cologne': 'Köln',
       'Luxembourg': 'Lëtzebuerg'}
PLACES = {
    'Brussels': ('Brussels', 1, 'below'), 'Antwerpen': ('Antwerp', 1, 'below'), 'Gent': ('Ghent', 1, 'below'),
    'Liège': ('Liège', 1, 'below'), 'Brugge': ('Bruges', 2, 'left'), 'Charleroi': ('Charleroi', 2, 'right'),
    'Namur': ('Namur', 2, 'right'), 'Mons': ('Mons', 3, 'left'), 'Hasselt': ('Hasselt', 3, 'right'), 'Arlon': ('Arlon', 3, 'right'),
    'Lille': ('Lille', 2, 'left'), 'Rotterdam': ('Rotterdam', 2, 'right'), 'Maastricht': ('Maastricht', 3, 'right'),
    'Eindhoven': ('Eindhoven', 3, 'right'), 'Luxembourg': ('Luxembourg', 2, 'right'), 'Middelburg': ('Middelburg', 3, 'right'),
    'Calais': ('Calais', 3, 'left'), 'Cologne': ('Cologne', 2, 'right'), 'Dover': ('Dover', 3, 'left'),
}


def rnd(c):
    return [round(c[0], 4), round(c[1], 4)]


def dp(points, tol):
    """Douglas-Peucker (iterative) on a list of [x, y]."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = points[a]; bx, by = points[b]
        dx, dy = bx - ax, by - ay
        norm = math.hypot(dx, dy) or 1e-12
        best, idx = -1.0, -1
        for i in range(a + 1, b):
            px, py = points[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / norm
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack.append((a, idx)); stack.append((idx, b))
    return [p for p, k in zip(points, keep) if k]


def dp_ring(ring, tol):
    """DP for closed rings: split at the vertex farthest from the start, simplify both halves, rejoin."""
    pts = ring[:-1] if ring[0] == ring[-1] else ring
    if len(pts) < 4:
        return ring
    k = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    a = dp(pts[:k + 1], tol)
    b = dp(pts[k:] + [pts[0]], tol)
    return a[:-1] + b


def clip_ring(ring, bbox):
    """Sutherland-Hodgman against an axis-aligned rectangle."""
    xmin, ymin, xmax, ymax = bbox
    edges = [(lambda p: p[0] >= xmin, lambda a, b: (xmin, a[1] + (b[1] - a[1]) * (xmin - a[0]) / (b[0] - a[0]))),
             (lambda p: p[0] <= xmax, lambda a, b: (xmax, a[1] + (b[1] - a[1]) * (xmax - a[0]) / (b[0] - a[0]))),
             (lambda p: p[1] >= ymin, lambda a, b: (a[0] + (b[0] - a[0]) * (ymin - a[1]) / (b[1] - a[1]), ymin)),
             (lambda p: p[1] <= ymax, lambda a, b: (a[0] + (b[0] - a[0]) * (ymax - a[1]) / (b[1] - a[1]), ymax))]
    out = [tuple(p) for p in ring]
    for inside, cut in edges:
        if not out:
            break
        src, out = out, []
        prev = src[-1]
        for cur in src:
            if inside(cur):
                if not inside(prev):
                    out.append(cut(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(cut(prev, cur))
            prev = cur
    if len(out) < 3:
        return None
    if out[0] != out[-1]:
        out.append(out[0])
    return [list(p) for p in out]


def clip_line(line, bbox):
    """Cohen-Sutherland per segment; returns a list of polylines inside bbox."""
    xmin, ymin, xmax, ymax = bbox

    def code(x, y):
        return (x < xmin) | ((x > xmax) << 1) | ((y < ymin) << 2) | ((y > ymax) << 3)

    def seg(x0, y0, x1, y1):
        c0, c1 = code(x0, y0), code(x1, y1)
        while True:
            if not (c0 | c1):
                return (x0, y0, x1, y1)
            if c0 & c1:
                return None
            c = c0 or c1
            if c & 8: x, y = x0 + (x1 - x0) * (ymax - y0) / (y1 - y0), ymax
            elif c & 4: x, y = x0 + (x1 - x0) * (ymin - y0) / (y1 - y0), ymin
            elif c & 2: x, y = xmax, y0 + (y1 - y0) * (xmax - x0) / (x1 - x0)
            else: x, y = xmin, y0 + (y1 - y0) * (xmin - x0) / (x1 - x0)
            if c == c0: x0, y0, c0 = x, y, code(x, y)
            else: x1, y1, c1 = x, y, code(x, y)

    parts, cur = [], []
    for a, b in zip(line, line[1:]):
        s = seg(a[0], a[1], b[0], b[1])
        if s is None:
            if len(cur) > 1: parts.append(cur)
            cur = []
            continue
        p0, p1 = [s[0], s[1]], [s[2], s[3]]
        if not cur:
            cur = [p0, p1]
        elif cur[-1] == p0:
            cur.append(p1)
        else:
            if len(cur) > 1: parts.append(cur)
            cur = [p0, p1]
        if (s[2], s[3]) != (b[0], b[1]):          # left the box mid-segment
            if len(cur) > 1: parts.append(cur)
            cur = []
    if len(cur) > 1:
        parts.append(cur)
    return parts


def polygons(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon':
        return geom['coordinates']
    return []


def lines(geom):
    if geom['type'] == 'LineString':
        return [geom['coordinates']]
    if geom['type'] == 'MultiLineString':
        return geom['coordinates']
    return []


def clip_polygon_feature(geom, bbox, tol):
    out = []
    for poly in polygons(geom):
        rings = []
        for i, ring in enumerate(poly):
            c = clip_ring(ring, bbox)
            if c is None:
                if i == 0:
                    break
                continue
            s = dp_ring(c, tol)
            if len(s) >= 4:
                rings.append([rnd(p) for p in s])
            elif i == 0:
                break
        if rings and len(rings[0]) >= 4:
            out.append(rings)
    if not out:
        return None
    return {'type': 'MultiPolygon', 'coordinates': out} if len(out) > 1 else {'type': 'Polygon', 'coordinates': out[0]}


def clip_line_feature(geom, bbox, tol):
    out = []
    for ln in lines(geom):
        for part in clip_line(ln, bbox):
            s = dp(part, tol)
            if len(s) >= 2:
                out.append([rnd(p) for p in s])
    if not out:
        return None
    return {'type': 'MultiLineString', 'coordinates': out} if len(out) > 1 else {'type': 'LineString', 'coordinates': out[0]}


def load(d, name):
    with open(os.path.join(d, name + '.geojson'), encoding='utf-8') as f:
        return json.load(f)['features']


def write(out_dir, name, features):
    path = os.path.join(out_dir, name + '.geojson')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{name}.geojson: {len(features)} features, {os.path.getsize(path) // 1024} KB')


def compact(points, closed):
    """Rounded to 2 decimals without repeats; what that collapses (a microstate, a small island) keeps 4."""
    for digits in (2, 4):
        out = []
        for p in points:
            q = [round(p[0], digits), round(p[1], digits)]
            if not out or out[-1] != q:
                out.append(q)
        if len(out) >= (4 if closed else 2):
            return out
    return None


def world(scale, src, out):
    """world.geojson (a feature per country, `cc`: its ISO 3166-1 alpha-2), world-borders.geojson, world-labels.geojson."""
    tol = WORLD_TOL[scale]
    feats, labels = [], {}
    for f in load(src, f'ne_{scale}_admin_0_countries_lakes'):
        p = f['properties']
        cc = next((c for c in (p.get('ISO_A2_EH'), p.get('ISO_A2')) if c and re.fullmatch('[A-Z]{2}', c)), None)
        polys = polygons(f['geometry'])
        if p.get('ADM0_A3') in COUNTRIES:
            polys = [[r for r in (clip_ring(ring, box) for ring in poly) if r]
                     for poly in polys for box in LAND_OUTSIDE if clip_ring(poly[0], box)]
        kept = []
        for poly in polys:
            simple = [dp_ring(ring, tol) if tol else ring for ring in poly]
            # A ring the tolerance collapses (an islet) keeps its own points.
            rings = [compact(s if len(s) >= 4 else ring, True) for s, ring in zip(simple, poly)]
            if rings and rings[0]:
                kept.append([r for r in rings if r])
        if kept:
            feats.append({'type': 'Feature', 'properties': {'cc': cc} if cc else {},
                          'geometry': {'type': 'MultiPolygon', 'coordinates': kept}})
        # One name per code, on the most populous of its features (Natural Earth's own label point); also for a country
        # the finer layer draws entirely (BE, NL, LU), named on the world sheet.
        people = p.get('POP_EST') or 0
        if cc and people >= labels.get(cc, (-1,))[0]:
            labels[cc] = (people, [round(p['LABEL_X'], 2), round(p['LABEL_Y'], 2)])
    write(out, 'world', feats)

    parts = []
    for f in load(src, f'ne_{scale}_admin_0_boundary_lines_land'):
        for ln in lines(f['geometry']):
            for box in LINE_OUTSIDE:
                for part in clip_line(ln, box):
                    line = compact(dp(part, tol) if tol else part, False)
                    if line:
                        parts.append(line)
    write(out, 'world-borders',
          [{'type': 'Feature', 'properties': {}, 'geometry': {'type': 'MultiLineString', 'coordinates': parts}}])
    write(out, 'world-labels',
          [{'type': 'Feature', 'properties': {'cc': cc}, 'geometry': {'type': 'Point', 'coordinates': at}}
           for cc, (_, at) in sorted(labels.items())])


def main(src, out):
    feats = []
    for f in load(src, 'ne_10m_admin_0_countries'):
        p = f['properties']
        iso = p.get('ADM0_A3')
        if iso in COUNTRIES:
            g = clip_polygon_feature(f['geometry'], DATA_BBOX, 0.0025 if iso == 'BEL' else 0.004)
            if g:
                feats.append({'type': 'Feature', 'properties': {'iso': iso, 'name': COUNTRIES[iso]}, 'geometry': g})
    write(out, 'countries', feats)

    feats = []
    for f in load(src, 'ne_10m_admin_0_boundary_lines_land'):
        p = f['properties']
        if p.get('ADM0_A3_L') in COUNTRIES or p.get('ADM0_A3_R') in COUNTRIES:
            g = clip_line_feature(f['geometry'], DATA_BBOX, 0.002)
            if g:
                feats.append({'type': 'Feature', 'properties': {'l': p.get('ADM0_A3_L'), 'r': p.get('ADM0_A3_R')}, 'geometry': g})
    write(out, 'borders', feats)

    feats = []
    for f in load(src, 'ne_10m_rivers_lake_centerlines') + load(src, 'ne_10m_rivers_europe'):
        p = f['properties']
        if f['geometry'] is None or p.get('featurecla') != 'River':
            continue
        g = clip_line_feature(f['geometry'], DATA_BBOX, 0.0015)
        if g:
            feats.append({'type': 'Feature', 'properties': {'name': p.get('name_en') or p.get('name'), 'rank': p.get('scalerank')}, 'geometry': g})
    write(out, 'rivers', feats)

    feats = []
    for f in load(src, 'ne_10m_urban_areas'):
        if (f['properties'].get('area_sqkm') or 0) < 2:
            continue
        g = clip_polygon_feature(f['geometry'], NEAR_BBOX, 0.0015)
        if g:
            feats.append({'type': 'Feature', 'properties': {}, 'geometry': g})
    write(out, 'urban', feats)

    feats = []
    for f in load(src, 'ne_10m_roads'):
        p = f['properties']
        if p.get('continent') != 'Europe' or p.get('type') not in ('Major Highway', 'Secondary Highway'):
            continue
        g = clip_line_feature(f['geometry'], NEAR_BBOX, 0.0015)
        if g:
            feats.append({'type': 'Feature', 'properties': {'major': p.get('type') == 'Major Highway'}, 'geometry': g})
    write(out, 'roads', feats)

    feats = []
    for f in load(src, 'ne_10m_railroads'):
        p = f['properties']
        if p.get('continent') != 'Europe' or (p.get('scalerank') or 99) > 10:
            continue
        g = clip_line_feature(f['geometry'], NEAR_BBOX, 0.0015)
        if g:
            feats.append({'type': 'Feature', 'properties': {}, 'geometry': g})
    write(out, 'rail', feats)

    feats = []
    for f in load(src, 'ne_10m_populated_places_simple'):
        p = f['properties']
        if p.get('name') in PLACES and p.get('adm0_a3') in COUNTRIES:
            label, rank, side = PLACES[p['name']]
            gap = {'Ghent': 24}.get(label, 5) if side == 'below' else 0   # Ghent's shop cluster sits on the city point
            props = {'name': label, 'rank': rank, 'side': side, 'gap': gap, 'iso': p['adm0_a3']}
            if label in OWN:
                props['own'] = OWN[label]
            feats.append({'type': 'Feature', 'properties': props,
                          'geometry': {'type': 'Point', 'coordinates': rnd(f['geometry']['coordinates'])}})
    feats.sort(key=lambda f: (f['properties']['rank'], f['properties']['name']))
    write(out, 'places', feats)
    missing = set(PLACES) - {k for k in PLACES if any(PLACES[k][0] == f['properties']['name'] for f in feats)}
    if missing:
        print('missing places:', sorted(missing))


if __name__ == '__main__':
    if len(sys.argv) == 5 and sys.argv[1] == '--world' and sys.argv[2] in WORLD_TOL:
        world(*sys.argv[2:])
    elif len(sys.argv) == 3:
        main(sys.argv[1], sys.argv[2])
    else:
        sys.exit('usage: python3 -I build-geo.py [--world <110m|50m>] <natural-earth-geojson-dir> <output-dir>')
