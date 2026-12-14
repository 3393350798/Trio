import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';

fs.mkdirSync(path.resolve('dist-electron'), { recursive: true });
const icon = new Resvg(fs.readFileSync('resources/trio.svg'), { font: { loadSystemFonts: false } });
fs.writeFileSync('dist-electron/trio.png', icon.render().asPng());

await build({
  entryPoints: ['electron/main.ts', 'electron/preload.ts'],
  outdir: 'dist-electron',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'node:sqlite', 'cpu-features', '*.node'],
  sourcemap: true,
});

console.log('[build-electron] Built dist-electron/main.cjs and dist-electron/preload.cjs');
