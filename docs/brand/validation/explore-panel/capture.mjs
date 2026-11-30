// Captures the ticket 10 validation screenshots into ./shots: every view at 1440×900, 390×844 and 844×390, light and dark.
//   node docs/brand/validation/explore-panel/capture.mjs            all shots
//   node docs/brand/validation/explore-panel/capture.mjs results    only names containing "results"
//   node docs/brand/validation/explore-panel/capture.mjs --serve    serve the pages on 127.0.0.1:8797 to look at them
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, serve } from './serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('--serve')) {
  const { base } = await serve(8797);
  console.log(`${base}docs/brand/validation/explore-panel/index.html?view=results  (views: results cards selected empty headings; ?theme=dark)`);
} else {
  const { errors, files } = await capture({ page: 'docs/brand/validation/explore-panel/index.html', views: ['results', 'cards', 'selected', 'empty', 'headings'], outDir: path.join(here, 'shots'), only: process.argv[2] });
  console.log(`${files.length} screenshots`);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
}
