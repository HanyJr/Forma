// Builds the GitHub Pages site into ../docs: product page + the live demo build of the app.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { RULES, SOURCES } from '../src/data/knowledge';
const j = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');
let html = readFileSync('site/template.html', 'utf8');
html = html.replace('/*RULES*/[]', j(RULES.map((r) => ({ kind: r.kind, text: r.text }))));
html = html.replace('/*SOURCES*/[]', j(SOURCES.map((s) => ({ cite: s.cite, url: s.url }))));
const MARK = readFileSync('../brand/mark-black.svg', 'utf8').match(/ d="([^"]+)"/)![1];
html = html.split('/*MARK*/').join(MARK);
mkdirSync('../docs/app', { recursive: true });
writeFileSync('../docs/index.html', html);
copyFileSync('dist/demo.html', '../docs/app/index.html');
copyFileSync('../brand/mark.svg', '../docs/icon.svg');
writeFileSync('../docs/.nojekyll', '');

// Over-the-air update for the iPhone app: the production web bundle + a manifest the app checks.
// Needs `node build.mjs --prod` first (dist/index.html must be the production build, not the demo).
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const prod = readFileSync('dist/index.html');
if (prod.includes('formaDemo')) throw new Error('dist/index.html is a demo build — run node build.mjs --prod');
mkdirSync('../docs/update', { recursive: true });
for (const f of readdirSync('../docs/update')) if (/^forma-.*\.html$/.test(f) && f !== `forma-${pkg.version}.html`) unlinkSync(`../docs/update/${f}`);
writeFileSync(`../docs/update/forma-${pkg.version}.html`, prod);
const notes = existsSync('dev/release-notes.txt') ? readFileSync('dev/release-notes.txt', 'utf8').trim() : '';
writeFileSync('../docs/update/manifest.json', JSON.stringify({
  version: pkg.version,
  minShell: pkg.forma?.minShell ?? 2,
  url: `forma-${pkg.version}.html`,
  sha256: createHash('sha256').update(prod).digest('hex'),
  size: prod.length,
  notes,
  ipa: 'https://github.com/HanyJr/Forma/releases/latest',
}, null, 1));
console.log('docs/ built (update', pkg.version + ')');

// Native app (1.3+): over-the-air engine update. The app downloads core.js when this version is newer than its own.
if (existsSync('dist/core.js')) {
  const core = readFileSync('dist/core.js');
  for (const f of readdirSync('../docs/update')) if (/^core-.*\.js$/.test(f) && f !== `core-${pkg.version}.js`) unlinkSync(`../docs/update/${f}`);
  writeFileSync(`../docs/update/core-${pkg.version}.js`, core);
  writeFileSync('../docs/update/native.json', JSON.stringify({
    version: pkg.version, core: `core-${pkg.version}.js`, sha256: createHash('sha256').update(core).digest('hex'), minApp: '1.4.1', notes,
  }, null, 1));
  console.log('native engine update', pkg.version);
}
