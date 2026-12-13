// Builds the headless core (training logic + view models) for the native app's JavaScriptCore.
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const version = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version;
mkdirSync('dist', { recursive: true });
const r = await esbuild.build({
  entryPoints: ['src/core/api.ts'], bundle: true, write: false, format: 'iife', target: ['safari16'], minify: process.argv.includes('--prod'),
  jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none', define: { __DEMO__: 'false', __VERSION__: JSON.stringify(version) },
});
const js = r.outputFiles[0].text;
writeFileSync('dist/core.js', js);
console.log(`dist/core.js ${(js.length / 1024).toFixed(0)} KB`);

// Exercise animation keyframes for the native renderer (precomputed: ~0.1 s saved at every launch).
const a = await esbuild.build({ entryPoints: ['src/anim/library.ts'], bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'automatic', jsxImportSource: 'preact', define: { __DEMO__: 'false', __VERSION__: JSON.stringify(version) } });
const tmp = new URL('./dist/_anims.mjs', import.meta.url);
writeFileSync(tmp, a.outputFiles[0].text);
const { ANIMATIONS } = await import(tmp.href);
const anims = JSON.stringify(ANIMATIONS());
writeFileSync('dist/anims.json', anims);
console.log(`dist/anims.json ${(anims.length / 1024).toFixed(0)} KB`);
