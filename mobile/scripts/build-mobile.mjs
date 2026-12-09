import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(here, '..');
const outdir = path.join(mobileDir, 'www');

await build({
  entryPoints: [path.join(mobileDir, 'src', 'mobile-bootstrap.js')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2022'],
  outfile: path.join(outdir, 'mobile-bootstrap.js'),
  sourcemap: false,
  minify: true
});

console.log('Built R2Ride native mobile bridge.');
