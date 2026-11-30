// Captures the ticket 09 validation screenshots into ./shots: every view at 1440×900, 390×844 and 844×390, light and dark.
//   node docs/brand/validation/globe/capture.mjs            all shots
//   node docs/brand/validation/globe/capture.mjs world      only names containing "world"
//   node docs/brand/validation/globe/capture.mjs --serve    serve the pages on 127.0.0.1:8797 to look at them
// The loopback server and the runner are shared with the Explore panel design (../explore-panel/serve.mjs).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, serve } from '../explore-panel/serve.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('--serve')) {
  const { base } = await serve(8797);
  console.log(`${base}docs/brand/validation/globe/index.html?view=world  (views: world region country transition; ?theme=dark)`);
} else {
  const { errors, files } = await capture({ page: 'docs/brand/validation/globe/index.html', views: ['world', 'region', 'country', 'transition'], outDir: path.join(here, 'shots'), only: process.argv[2] });
  console.log(`${files.length} screenshots`);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
}
