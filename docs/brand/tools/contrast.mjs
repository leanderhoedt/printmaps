// WCAG 2.x contrast check: Gate A concept tokens (record) + the approved Direction A tokens (DESIGN-TOKENS.md).
// Run: node docs/brand/tools/contrast.mjs   (exits 1 if any pair misses its threshold, unless it is marked expect: 'fail')
// Thresholds: text = 4.5 (normal body), large = 3 (>=24px or >=18.66px bold), ui = 3 (non-text UI / graphics).

const lum = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const NEED = { text: 4.5, large: 3, ui: 3 };

// [foreground, background, use, note, expect='pass'|'fail']
const concepts = {
  'Concept A — Printed Atlas (light)': {
    t: { paper: '#F7F4ED', panel: '#FFFEFB', ink: '#192126', muted: '#59636A', line: '#D9D7CF', vermillion: '#EC5037', 'vermillion-ink': '#C2381F', cobalt: '#2B52CE', sage: '#C7D9CE', focus: '#205CCB', error: '#B72626', white: '#FFFFFF' },
    pairs: [
      ['ink', 'paper', 'text', 'body copy'],
      ['ink', 'panel', 'text', 'card copy'],
      ['muted', 'paper', 'text', 'secondary copy'],
      ['muted', 'panel', 'text', 'secondary copy on cards'],
      ['ink', 'sage', 'text', 'copy on sage band'],
      ['muted', 'sage', 'large', 'muted on sage: large text only'],
      ['vermillion', 'paper', 'ui', 'markers, registration motif, display >=24px'],
      ['vermillion-ink', 'paper', 'text', 'proposed text-safe vermilion'],
      ['white', 'vermillion-ink', 'text', 'primary button label'],
      ['white', 'vermillion', 'large', 'spec vermilion as button fill: large text only'],
      ['ink', 'vermillion', 'large', 'ink on vermilion: large text only'],
      ['cobalt', 'paper', 'text', 'links, map accents'],
      ['white', 'cobalt', 'text', 'cobalt buttons / cluster labels'],
      ['panel', 'error', 'text', 'danger button hover label'],
      ['focus', 'paper', 'ui', 'focus ring'],
      ['focus', 'panel', 'ui', 'focus ring on cards'],
      ['error', 'paper', 'text', 'error text'],
    ],
  },
  'Concept A — Printed Atlas (dark)': {
    t: { paper: '#151A1D', panel: '#222B30', ink: '#F7F4ED', muted: '#BAC5CB', vermillion: '#FF7A60', cobalt: '#89A2FF', sage: '#31433A', focus: '#B7C5FF', error: '#FF9A9A' },
    pairs: [
      ['ink', 'paper', 'text', 'body copy'],
      ['ink', 'panel', 'text', 'card copy'],
      ['muted', 'paper', 'text', 'secondary copy'],
      ['muted', 'panel', 'text', 'secondary copy on cards'],
      ['vermillion', 'paper', 'text', 'accent text'],
      ['paper', 'vermillion', 'text', 'primary button label (dark)'],
      ['cobalt', 'paper', 'text', 'links'],
      ['focus', 'paper', 'ui', 'focus ring'],
      ['error', 'paper', 'text', 'error text'],
      ['panel', 'error', 'text', 'danger button hover label (dark)'],
      ['ink', 'sage', 'text', 'copy on sage band'],
    ],
  },
  'Approved A — final tokens (light)': {
    t: { paper: '#F7F4ED', panel: '#FFFEFB', 'panel-2': '#FBF1EA', ink: '#192126', muted: '#59636A', 'vermillion-ink': '#C2381F', vermillion: '#EC5037', cobalt: '#2B52CE', sage: '#C7D9CE', focus: '#205CCB', error: '#B72626', 'on-accent': '#FFFFFF', 'map-land': '#F1ECE2', 'map-label': '#59636A', 'cobalt-dark': '#89A2FF', 'muted-dark': '#BAC5CB' },
    pairs: [
      ['ink', 'paper', 'text', 'body'], ['muted', 'paper', 'text', 'secondary'], ['muted', 'panel', 'text', 'secondary on cards'],
      ['ink', 'panel-2', 'text', 'selected card text'], ['muted', 'panel-2', 'text', 'selected card secondary'],
      ['on-accent', 'vermillion-ink', 'text', 'primary button / selected marker label'], ['paper', 'ink', 'text', 'cluster count (ink cluster, paper numeral)'],
      ['vermillion-ink', 'paper', 'text', 'accent text'], ['cobalt', 'paper', 'text', 'links'], ['ink', 'sage', 'text', 'applied pill'],
      ['map-label', 'map-land', 'text', 'map place labels'], ['focus', 'paper', 'ui', 'focus ring'], ['focus', 'map-land', 'ui', 'focus ring on the basemap'], ['error', 'paper', 'text', 'error text'],
      ['panel', 'error', 'text', 'danger hover label'], ['ink', 'vermillion-ink', 'ui', 'ink outline around selected marker'],
      ['paper', 'ink', 'text', 'social: ink plate type'], ['vermillion', 'ink', 'large', 'social: ink plate display accent'],
      ['cobalt-dark', 'ink', 'text', 'social: ink plate secondary accent'], ['paper', 'vermillion-ink', 'text', 'social: vermilion field type'],
      ['on-accent', 'vermillion-ink', 'text', 'social: vermilion field white type'], ['ink', 'vermillion-ink', 'large', 'social: ink display on vermilion field'],
      ['muted-dark', 'ink', 'text', 'social: ink plate secondary text'],
    ],
  },
  'Approved A — final tokens (dark)': {
    t: { paper: '#151A1D', panel: '#222B30', 'panel-2': '#2A2422', ink: '#F7F4ED', muted: '#BAC5CB', 'vermillion-ink': '#FF7A60', cobalt: '#89A2FF', sage: '#31433A', focus: '#B7C5FF', error: '#FF9A9A', 'on-accent': '#151A1D', 'map-land': '#1C2226', 'map-label': '#BAC5CB' },
    pairs: [
      ['ink', 'paper', 'text', 'body'], ['muted', 'paper', 'text', 'secondary'], ['muted', 'panel', 'text', 'secondary on cards'],
      ['ink', 'panel-2', 'text', 'selected card text'], ['muted', 'panel-2', 'text', 'selected card secondary'],
      ['on-accent', 'vermillion-ink', 'text', 'primary button / selected marker label'], ['paper', 'ink', 'text', 'cluster count (ink cluster, paper numeral)'],
      ['vermillion-ink', 'paper', 'text', 'accent text'], ['cobalt', 'paper', 'text', 'links'], ['ink', 'sage', 'text', 'applied pill'],
      ['map-label', 'map-land', 'text', 'map place labels'], ['focus', 'paper', 'ui', 'focus ring'], ['focus', 'map-land', 'ui', 'focus ring on the basemap'], ['error', 'paper', 'text', 'error text'],
      ['panel', 'error', 'text', 'danger hover label'],
      ['on-accent', 'ink', 'text', 'dark marker numeral on light marker'], ['vermillion-ink', 'map-land', 'ui', 'dark selected marker against the map'],
    ],
  },
  'Concept B — Workshop Index (light)': {
    t: { sheet: '#F1F3F4', panel: '#FFFFFF', tint: '#E4E8EA', carbon: '#121518', graphite: '#3B4248', steel: '#5F6870', rule: '#C8CED2', signal: '#FFD400', error: '#C42B1C', white: '#FFFFFF' },
    pairs: [
      ['carbon', 'sheet', 'text', 'body copy'],
      ['carbon', 'panel', 'text', 'card copy'],
      ['graphite', 'sheet', 'text', 'secondary copy'],
      ['steel', 'sheet', 'text', 'muted labels'],
      ['steel', 'panel', 'text', 'muted labels on cards'],
      ['steel', 'tint', 'text', 'muted labels on tint bar'],
      ['carbon', 'signal', 'text', 'labels on signal yellow'],
      ['white', 'carbon', 'text', 'primary button label'],
      ['signal', 'carbon', 'text', 'yellow on carbon rail'],
      ['signal', 'sheet', 'ui', 'yellow alone on white: always pair with carbon edge', 'fail'],
      ['panel', 'error', 'text', 'danger button hover label'],
      ['carbon', 'sheet', 'ui', 'focus ring (carbon)'],
      ['error', 'sheet', 'text', 'error text'],
    ],
  },
  'Concept B — Workshop Index (dark)': {
    t: { sheet: '#0E1113', panel: '#171B1F', carbon: '#EEF1F2', graphite: '#C3CAD0', steel: '#97A1A9', signal: '#FFD400', error: '#FF8A7A', ink: '#121518' },
    pairs: [
      ['carbon', 'sheet', 'text', 'body copy'],
      ['carbon', 'panel', 'text', 'card copy'],
      ['steel', 'sheet', 'text', 'muted labels'],
      ['steel', 'panel', 'text', 'muted labels on cards'],
      ['signal', 'sheet', 'text', 'yellow text / focus'],
      ['ink', 'signal', 'text', 'primary button label (dark)'],
      ['error', 'sheet', 'text', 'error text'],
      ['panel', 'error', 'text', 'danger button hover label (dark)'],
    ],
  },
};

let failed = 0;
for (const [name, { t, pairs }] of Object.entries(concepts)) {
  console.log(`\n#### ${name}\n\n| Foreground | Background | Ratio | Use | Needs | Result | Note |\n|---|---|---|---|---|---|---|`);
  for (const [fg, bg, use, note, expect = 'pass'] of pairs) {
    const r = ratio(t[fg], t[bg]);
    const pass = r >= NEED[use];
    const expectedFail = expect === 'fail';
    if (!pass && !expectedFail) failed++;
    console.log(`| \`${fg}\` ${t[fg]} | \`${bg}\` ${t[bg]} | ${r.toFixed(2)}:1 | ${use} | ${NEED[use]}:1 | ${pass ? 'pass' : expectedFail ? 'fail (by design)' : 'FAIL'} | ${note} |`);
  }
}
console.log(`\n${failed ? `${failed} unexpected failure(s)` : 'All required pairs pass.'}`);
process.exit(failed ? 1 : 0);
