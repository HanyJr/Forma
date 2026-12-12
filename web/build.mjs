// Builds one self-contained index.html (JS + CSS inlined) used by the iOS app and for testing.
import * as esbuild from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const prod = process.argv.includes('--prod');
// --demo: public website build — neutral sample person ("Alex") with a sample month
const demo = process.argv.includes('--demo');
const out = demo ? 'dist/demo.html' : 'dist/index.html';
mkdirSync('dist', { recursive: true });
const r = await esbuild.build({
  entryPoints: ['src/main.tsx'], bundle: true, write: false, outdir: 'dist', format: 'iife', target: ['safari15'],
  jsx: 'automatic', jsxImportSource: 'preact', minify: prod, sourcemap: false, legalComments: 'none', metafile: true,
  define: { __DEMO__: JSON.stringify(demo) },
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = r.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
const iconB64 = readFileSync(new URL('../brand/mark.svg', import.meta.url)).toString('base64');
const html = `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="theme-color" content="#0b9a4c" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${iconB64}" />
<link rel="apple-touch-icon" href="data:image/svg+xml;base64,${iconB64}" />
<title>Forma — your free personal trainer</title>
<style>${css}</style>
</head>
<body>
<div id="app"></div>
<script>${js.replace(/<\/script>/g, '<\\/script>')}</script>
</body>
</html>`;
writeFileSync(out, html);
console.log(`${out} ${(html.length / 1024).toFixed(0)} KB`);
