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
  define: { __DEMO__: JSON.stringify(demo), __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version) },
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = r.outputFiles.find((f) => f.path.endsWith('.css'))?.text ?? '';
// Pulse fonts, embedded so the app works fully offline (SIL Open Font License, via @fontsource)
const FONTS = [
  ['Barlow', 400, '@fontsource/barlow/files/barlow-latin-400-normal.woff2'],
  ['Barlow', 500, '@fontsource/barlow/files/barlow-latin-500-normal.woff2'],
  ['Barlow', 600, '@fontsource/barlow/files/barlow-latin-600-normal.woff2'],
  ['Barlow', 700, '@fontsource/barlow/files/barlow-latin-700-normal.woff2'],
  ['Barlow Condensed', 600, '@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2'],
  ['Barlow Condensed', 700, '@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2'],
  ['Barlow Condensed', 800, '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2'],
  ['Cairo', 500, '@fontsource/cairo/files/cairo-arabic-500-normal.woff2'],
  ['Cairo', 700, '@fontsource/cairo/files/cairo-arabic-700-normal.woff2'],
];
const fontCss = FONTS.map(([fam, w, f]) => `@font-face{font-family:'${fam}';font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${readFileSync(new URL('./node_modules/' + f, import.meta.url)).toString('base64')}) format('woff2')${fam === 'Cairo' ? ";unicode-range:U+0600-06FF,U+0750-077F,U+0870-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E" : ''}}`).join('\n');
const iconB64 = readFileSync(new URL('../brand/mark.svg', import.meta.url)).toString('base64');
const html = `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, maximum-scale=1, user-scalable=no" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
<meta name="theme-color" content="#000000" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${iconB64}" />
<link rel="apple-touch-icon" href="data:image/svg+xml;base64,${iconB64}" />
<title>Forma — your free personal trainer</title>
<style>${fontCss}\n${css}</style>
</head>
<body>
<div id="app"></div>
<script>${js.replace(/<\/script>/g, '<\\/script>')}</script>
</body>
</html>`;
writeFileSync(out, html);
console.log(`${out} ${(html.length / 1024).toFixed(0)} KB`);
