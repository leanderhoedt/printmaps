// Copies the landing's street-level Ghent plate and the Ghent demo fixtures into social.html (between markers),
// so the social assets use the same OSM geography and the same demo positions as the landing. Run after the
// landing rebuilds docs/brand/validation/landing/data/plate-ghent.svg:  node docs/brand/validation/social/sync-plate.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const data = path.join(here, '../landing/data');
const svg = readFileSync(path.join(data, 'plate-ghent.svg'), 'utf8');
const geo = JSON.parse(readFileSync(path.join(data, 'shops-demo.geojson'), 'utf8'));

const open = svg.match(/^<svg\b[^>]*>/)[0];
const viewBox = open.match(/viewBox="([^"]+)"/)[1];
const frame = open.match(/data-frame="([^"]+)"/)[1].split(',').map(Number); // w,s,e,n
if (!/data-projection="web-mercator"/.test(open)) throw new Error('plate-ghent.svg: expected web-mercator projection');
const inner = svg.slice(open.length, svg.lastIndexOf('</svg>'))
  .replace(/<title[^>]*>.*?<\/title>/s, '')
  .replace(/<text class="pg-credit"[^>]*>.*?<\/text>/s, ''); // each asset prints its own visible OSM credit

const shops = geo.features.filter((f) => f.properties.city === 'Ghent')
  .map((f) => ({ id: f.properties.id, precision: f.properties.precision, lonlat: f.geometry.coordinates }));

const symbol = `<symbol id="plate-ghent" viewBox="${viewBox}"><!-- © OpenStreetMap contributors, ODbL 1.0 (copied from landing/data/plate-ghent.svg by sync-plate.mjs) -->${inner}</symbol>`;
const dataJs = `<script>const GHENT = ${JSON.stringify({ viewBox: viewBox.split(' ').map(Number), frame, shops })};</script>`;

const file = path.join(here, 'social.html');
let html = readFileSync(file, 'utf8');
const put = (name, body) => {
  const re = new RegExp(`(<!--${name}:start-->)[\\s\\S]*?(<!--${name}:end-->)`);
  if (!re.test(html)) throw new Error(`social.html: missing ${name} markers`);
  html = html.replace(re, (_, open, close) => open + body + close); // a function, so `$` in the body is never a pattern
};
put('PLATE-GHENT', symbol);
put('GHENT-DATA', dataJs);
writeFileSync(file, html);
console.log(`synced plate-ghent (${viewBox}, frame ${frame.join(',')}) and ${shops.length} Ghent demo shops`);
