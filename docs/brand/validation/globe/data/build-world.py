"""Natural Earth 1:110m (public domain) -> two small GeoJSON files for the globe validation design (ticket 09).

Usage (downloads are untrusted data: run with -I, pass paths, execute nothing from the download dir):
    python3 -I build-world.py <dir-with-the-NE-110m-geojson> <output-dir>
Standard library only. Keeps the fields the design reads and rounds coordinates to 2 decimals (~1 km), which is below
the 1:110m data's own precision.
"""
import json
import os
import sys


def rnd(c):
    if isinstance(c[0], (int, float)):
        return [round(c[0], 2), round(c[1], 2)]
    return [rnd(x) for x in c]


def main(src, out):
    with open(os.path.join(src, 'ne_110m_admin_0_countries.geojson'), encoding='utf-8') as f:
        countries = json.load(f)
    feats = []
    for ft in countries['features']:
        p = ft['properties']
        iso = p['ISO_A3'] if p.get('ISO_A3') not in (None, '-99') else p['ADM0_A3']   # France, Norway, Kosovo carry -99
        feats.append({'type': 'Feature',
                      'properties': {'iso': iso, 'name': p['NAME_EN'] or p['NAME'],
                                     'label': [round(p['LABEL_X'], 2), round(p['LABEL_Y'], 2)]},
                      'geometry': {'type': ft['geometry']['type'], 'coordinates': rnd(ft['geometry']['coordinates'])}})
    with open(os.path.join(out, 'world-countries.geojson'), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, separators=(',', ':'), ensure_ascii=False)

    with open(os.path.join(src, 'ne_110m_admin_0_boundary_lines_land.geojson'), encoding='utf-8') as f:
        borders = json.load(f)
    lines = [{'type': 'Feature', 'properties': {},
              'geometry': {'type': ft['geometry']['type'], 'coordinates': rnd(ft['geometry']['coordinates'])}}
             for ft in borders['features']]
    with open(os.path.join(out, 'world-borders.geojson'), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': lines}, f, separators=(',', ':'))
    print(len(feats), 'countries,', len(lines), 'border lines')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
